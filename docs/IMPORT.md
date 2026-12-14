# Bulk import: allrecipes

`src/import/import-allrecipes.ts` fills the database with about 24,700 English
recipes from a public allrecipes.com dump — those whose ingredients the
catalog knows completely. Where the data comes from, its
licence and how to produce `data/allrecipes.ndjson` from it is described in
[docs/TOOLS.md](TOOLS.md). The data stays local; none of it is in this
repository.

**Step by step**, from the repository root, with the database running and
migrated (steps 1 to 4 of [Getting started](../README.md#-getting-started)):

1. Download `dataset.csv` from Zenodo record 15169428 (`zenodo.org/records/15169428`)
   into `data/`.
2. Create the Python environment for the tools, once:

   ```bash
   python3 -m venv tools/.venv
   tools/.venv/bin/pip install -r tools/requirements.txt
   ```

3. Convert the CSV into `data/allrecipes.ndjson`. This runs the ingredient
   parser over every ingredient line and takes several minutes; a progress bar
   shows how far it is:

   ```bash
   tools/.venv/bin/python tools/allrecipes-csv-to-json.py
   ```

4. Empty the tables and run the import:

   ```bash
   docker compose exec db psql -U recipe -d recipe \
     -c 'TRUNCATE recipe_ingredient, ingredient_alias, recipe, ingredient;'
   npm run import:allrecipes -w api
   ```

   **The `TRUNCATE` deletes every recipe in `recipe`, your own included:** run
   `npm run db:backup` first. The import writes into `recipe`, the database
   named in `.env`, never into the test database. To see the result, run the
   API against `recipe` with `npm run serve:nest`; the import has already built
   it.

The NDJSON only has to be produced again when the source or the converter
changes; the import can be repeated from step 4.

All four tables go into one `TRUNCATE`, because Postgres refuses to empty a
table that another table still references.

**It is a script, not an endpoint.** It starts Nest as an application context,
without HTTP, and writes every recipe through `RecipesService.importRecipe()`
as one nested `create`, which Prisma runs as a transaction. The npm script
compiles with `nest build` and runs the result with `node`. `class-validator`
does not run outside HTTP, so the adapter (`allrecipes.adapter.ts`) checks the
data itself.

**What the counters mean.** Each line of the file ends up in exactly one:

| Counter | Meaning |
|---|---|
| `imported` | written |
| `skipped` | rejected by the adapter before any write: broken source data |
| `unknown` | a line names an ingredient the catalog does not know; nothing written |
| `duplicates` | refused by the unique index on (`source_name`, `external_id`) — the source holds about 2,100 copies |
| `failed` | any other error; the source URL is printed |

**The import creates no ingredients.** It loads the ingredient catalog first:
`apps/api/prisma/ingredient-catalog.json` goes into `ingredient` and
`ingredient_alias` in a transaction of its own. The importer then reads all
English aliases once into a map, alias → ingredient id, and resolves every
recipe in memory. A recipe with one line that matches no alias counts as
`unknown` and is not written. `POST /recipes` and `PATCH /recipes/:id` still
create an ingredient they do not know.

**How a line is read.** The ingredient name comes from `Ingredient_Names`, which
the converter fills with `ingredient-parser-nlp` (see
[docs/TOOLS.md](TOOLS.md)). Amount, unit and note come from the
source's own split into name, quantity, unit and remainder. Where that split
has an ingredient word in its unit field, unit and note come from
`Ingredient_Details` instead, the parser's reading of the line:

| Source line | Stored as |
|---|---|
| `2 cups white sugar` | `white sugar`, 2, `CUP` |
| `1 (18.25 ounce) package yellow cake mix` | `yellow cake mix`, 1, `PACK`, note `18.25 ounce` |
| `5 fluid ounces heavy cream` | `heavy cream`, 5, `FLUID_OUNCE` |
| `1 (14.5 ounce) can diced tomatoes` | `canned diced tomatoes`, 1, `CAN` |
| `1 teaspoon crushed red pepper` | `red pepper flakes`, 1, `TEASPOON` |
| `0.33 cup butter or margarine, melted` | `butter`, 0.33, `CUP`, note `or margarine, melted` |
| `salt and ground black pepper to taste` | two lines: `salt` and `black pepper`, each with note `to taste` |
| `4 egg yolks, beaten` | `egg yolk`, 4, `PIECE`, note `beaten` |
| `6 ears sweet corn, husked and cleaned` | `sweet corn`, 6, no unit, note `ears, husked and cleaned` |

Rules behind the table: "can" and "crushed" are read from the original line,
because the parser drops them. A line with "or" keeps the first name as the
ingredient and the rest in the note; any other line with several names becomes
one row per name, with the amount on the first only. No unit word means
`PIECE`; a word the `Unit` enum does not know (ears, leaves, drops) opens the
note and leaves the unit empty.

**What gets skipped.** A recipe without a recipe id in its URL, without
instructions or ingredients, without parsed names, with a title over 100
characters, or with an ingredient whose name in the source's split is empty or
begins with a dash or a digit (then the source's amount is wrong, e.g.
`1 1/4 cups` arrives as amount 1). Also a recipe whose split name is a broken
phrase (`and cooled rice`) while the original line begins with a digit.

**Do not run `npx prisma db seed` inside `apps/api` afterwards:** it empties
every table in the `recipe` database, imported recipes included.
`npm run db:seed` from the root uses `recipe_test` and leaves them alone.
