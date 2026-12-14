# API — how the endpoints work

The endpoint list is in the [README](../README.md#-api-endpoints). This file explains what happens behind them.

## How the two searches differ

Both search endpoints take `?search=` and both match on a substring, but they
compare against different columns.

`GET /recipes?search=` filters on `recipe.title`, which stores the display form.
There is no second column to compare against, so the query asks Postgres to
ignore case with `mode: 'insensitive'` — Prisma turns that into `ILIKE`.

`GET /ingredients?search=` returns the ingredients that have an alias containing
the term, and pushes the term through the same `normalizeIngredientName` that
wrote the column.
Both sides are lowercase, trimmed and NFC-normalized by the time they meet, so
no `mode` is needed.

The result is **ordered by usage** (#33): the number of `recipe_ingredient`
lines pointing to the ingredient, most first, then `nameNormalized`, then
`language` (`DE` before `EN`), so both backends return the same order. Lines
are counted, not distinct recipes.

The rule that follows: **compare normalized values, display one of the four
names.** The search, `POST /ingredients` and the lookup inside `POST /recipes`
all compare against `ingredient_alias.alias`, which is stored normalized. The
search reads the aliases of both languages (#44), so "Salz" and "salt" find the
same catalog entry. The API returns all four names; the frontend picks the
one for its language, falling back to the other number when one form is missing.

The .NET API does the same: the recipe search uses `EF.Functions.ILike`, the
ingredient search `EF.Functions.Like`.

## `POST /recipes`: one request, one transaction

`POST /recipes` receives the recipe and its ingredient list in a single request.
Ingredients are referenced by name, never by id. For each line the service
normalizes the name and looks it up in `ingredient_alias` with the recipe's
`language`: a hit links that ingredient, otherwise a new one is created together
with its name as the first alias, in one nested write. English "paprika" is
therefore the spice from the catalog, while German "Paprika" finds no alias
(paprika, DE) and becomes an ingredient of its own. A name that appears twice in
one request — `"Salz"` for the soup and `" salz "` to taste — is looked up once;
the ids are kept in a `Map` keyed by the normalized name, so both lines point at
the same ingredient. `position` is taken from the index in the incoming list,
starting at 1.

`language` is required in the body and decides where a **new** ingredient's
name goes: `"DE"` writes `nameDe`, `"EN"` writes `nameEn`, the other column stays
`NULL`, and `nameNormalized` holds the name in that language. An existing
ingredient is linked unchanged. `POST /ingredients` takes the same `language`
field for the same reason, plus an optional `translation`: the name in the
other language, which fills the other name column and becomes a second alias
in that language. `{ "name": "Quitte", "language": "DE", "translation": "quince" }`
writes `nameDe` = Quitte, `nameEn` = quince and the aliases (quitte, DE) and
(quince, EN); an English recipe with "quince" then links that row. `PATCH /recipes/:id` may omit it; new ingredients in
a replaced list then take the recipe's stored language, and a `language` in the
same request wins over the stored one. The detail response carries the recipe's
`language`.

Three things are called "ingredient" here, and the code gives each its own word,
in both backends: an `ingredientLine` is what the request sent, an `ingredient`
is the row in the table, and a `recipeIngredient` is the link between a recipe
and one of them.

The request DTO has no `sourceUrl`, `sourceName` or `externalId`. Provenance
belongs to the importer, which writes through its own input type, and
`forbidNonWhitelisted` answers 400 if a client sends those fields anyway.

`buildRecipeCreateData` builds the insert's `data` and runs no query, so each
caller chooses its own `include` or `select`. Prisma derives the result type
from that argument: `create()` includes the ingredient lines for the mapper, the
importer selects only the `id`.

All of it runs in **one transaction**: the ingredients first, the recipe and its
join rows last. If anything fails, nothing is written. Every call inside the
`$transaction` callback goes through `transactionClient`; a `this.prisma.` call
in there would commit on its own.

On success the response is `201` with the same shape as `GET /recipes/:id`. The
mapper runs after the commit, outside the transaction.

**Aliases decide, in both backends.** `resolveIngredientIds` (Nest) and
`ResolveIngredientsAsync` (.NET), shared by `POST /recipes` and
`PATCH /recipes/:id`, look up `ingredient_alias` only; `nameNormalized` is the
row's key, not a search column. A line may carry an `ingredientId` (#44): if its
name is not an alias yet, it becomes an alias of that ingredient; if it already
points to another ingredient, the answer is `409`. Two requests that create the
same new name at the same moment: the second fails with a `500`.

## `DELETE /recipes/:id`: one statement, no transaction

The foreign key from `recipe_ingredient` to `recipe` is `ON DELETE CASCADE`, so
one `DELETE` removes the recipe and its ingredient lines. The ingredients stay.

The service deletes without looking first: a missing row raises Prisma error
`P2025` and becomes a `404`. A successful delete answers `204 No Content`.

## `PATCH /recipes/:id`: fields in place, ingredient list replaced

A field missing from the request is left untouched: Prisma treats `undefined` as
"do not change", so `{ "title": "…" }` renames the recipe and nothing else.
`null` is different — it clears a nullable column such as `description`, and is
rejected with a `400` for a `NOT NULL` one (see "Optional is not the same as
nullable" under [DTOs, mappers and validation](BACKEND.md#dtos-mappers-and-validation)).

A present `ingredients` replaces the whole list. Inside one transaction the
service updates the recipe's own fields, resolves the ingredient names exactly
as `POST /recipes` does — both call the same private `resolveIngredientIds` —
deletes every `recipe_ingredient` row of the recipe and writes the new list,
positions again taken from the index. An ingredient that dropped out of the list
is unlinked, not deleted; it stays in `ingredient` for other recipes.

`updated_at` is set by database triggers, also when only the ingredient list
changes. Replacing gives the join rows new ids on every edit.

**The order inside the transaction matters.** The recipe update runs first, so
an unknown id answers `404` before anything is written, also for a request that
carries only `ingredients`. The `catch` sits around the whole `$transaction`,
never inside the callback, or Prisma would commit.

On success the response is `200` with the updated recipe, read with
`findUniqueOrThrow` at the end of the transaction.

## Duplicates: let the constraint decide

`POST /ingredients` does not look for an existing row before it writes. It
inserts the ingredient and its aliases (the name, and the translation if one is
given) in one write, and the unique indexes decide: (`alias`, `language`) on
`ingredient_alias` and (`name_normalized`, `language`) on `ingredient`. If the
name or the translation is taken in its language, Postgres
refuses the insert, nothing of the write remains, Prisma raises error code `P2002`,
and the service turns that into `409 Conflict`. The .NET backend follows the same
rule against the same indexes; only the name of the refusal differs, where Npgsql
reports SQLSTATE `23505` inside an EF Core `DbUpdateException`.

`POST /recipes` relies on the same indexes for the ingredients it creates.

- **The first spelling wins.** `" ZWIEBEL "` and `"Zwiebel"` normalize to the
  same value, so whichever arrives second is refused, and the ingredient keeps
  the display form of the first. There is no `PATCH /ingredients` in V1;
  rename it in Prisma Studio.
- **A name is taken per language.** "Eier" in German is an alias of the
  catalog entry egg, so `{ "name": "Eier", "language": "DE" }` answers 409. In
  English there is no alias "eier", so the same name with `"EN"` creates a new
  ingredient.
