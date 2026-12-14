# Backend — NestJS

Workspace, conventions, CI, and how requests are validated.

## Workspace and conventions

The API is an npm workspace named `api`. Run its scripts from the repository
root using the `-w` flag:

```bash
npm run start:dev -w api    # watch mode
npm run start:prod -w api   # run the compiled build from dist/
npm run build -w api        # production build
npm run lint -w api         # oxlint over src/
npm run format -w api       # prettier over src/
npm install <pkg> -w api    # add a dependency to the API, not to the root
```

There is no test runner yet; it is chosen with the first test ticket.

Always pass `-w api` when installing. Because npm workspaces hoist packages
into the root `node_modules`, an import can resolve successfully even though
the dependency is not declared in `apps/api/package.json` — which only breaks
once the API is deployed on its own.

Environment variables are read from the `.env` file in the repository root.
`npm run <script> -w api` sets the working directory to `apps/api`, not to the
repository root, so both places that load the file resolve it two levels up:
`ConfigModule` in `src/app.module.ts` for the running application, and
`prisma7.config.ts` for the Prisma CLI.

Inside `src/`, each area of the domain gets one folder holding three files: a
module, a controller and a service. The controller receives HTTP requests and
knows about paths, status codes and query parameters. The service holds the
logic and is the only place a database query may live. The module wires the two
together — it binds the controller to routes at startup and makes the service
injectable, but takes no part in handling a request.

New folders are created with `npx nest g module <name>` from inside
`apps/api`, which also registers the module in `src/app.module.ts`.

The API is compiled to CommonJS (`"module": "nodenext"` in
`apps/api/tsconfig.json`, no `type` field), so relative imports are written
without a file extension.

A doc block says in one sentence what a declaration is or does. A
self-explanatory interface gets none. The block sits directly above the
declaration, not above the imports, so the editor shows it on hover. The .NET
backend follows the same rule with `/// <summary>`.

## CI

[`.github/workflows/ci.yml`](../.github/workflows/ci.yml) runs on every push and
pull request. It starts a PostgreSQL 18 service, builds both backends, applies
the migrations, starts both APIs and runs `npm run compare`, which seeds before
each run itself. On failure it prints both server logs.

The service mirrors the local `db-test` container (user and password `test`,
database `recipe_test`, host port 5433), because `db:seed` always uses
`config.testDb` from `package.json`. The workflow needs no repository secrets.

## Shared normalization test cases

Ingredient names are normalized twice, in `apps/api/src/common/normalize-name.ts`
and in the .NET `IngredientName.Normalize`. Both apply the same steps in the
same order — NFC, runs of whitespace to one space, trim, lowercase — and both
must produce these results:

| Input | Expected | Guards against |
|---|---|---|
| `"ZWIEBEL"` | `zwiebel` | case |
| `"  Zwiebel  "` | `zwiebel` | surrounding whitespace |
| `"Crème  fraîche"` | `crème fraîche` | repeated whitespace |
| `"Frühlingszwiebel"` with a decomposed `ü` (`u` + U+0308) | same as the composed spelling | missing NFC |
| `"Öl"` | `öl` | lowercasing beyond ASCII |

These cases are meant to run against both backends in CI.

## DTOs, mappers and validation

No Prisma row ever leaves a service. Each feature folder holds a `dto/` folder
and a mapper, and the three shapes involved are deliberately different:

| | Prisma model | Response DTO | Request DTO |
|---|---|---|---|
| Describes | how a row is stored | what the API returns | what a client may send |
| `ingredient.id` | ✓ | ✓ | —, Postgres assigns it |
| `ingredient.nameNormalized` | ✓ | — | —, the service derives it |

`RecipeDetailDto` exposes `ingredients`, which exists in no table: the mapper
builds it from `recipeIngredients`, pulls the ingredient name up one table,
converts `amount` from a Prisma `Decimal` to a number and drops the join row's
`id` and `recipeId`. The list DTO leaves out `instructions`.

Each mapper derives its input type from the `select` or `include` constant the
service queries with (`Prisma.RecipeGetPayload<{ select: typeof
recipeListSelect }>`), so a column removed from the query is a compiler error
in the mapper.

**Response DTOs are interfaces, request DTOs are classes.** A global
`ValidationPipe` in `main.ts` checks request DTOs through their
`class-validator` decorators and needs the class at runtime; an interface would
pass unchecked. Its options: `whitelist` drops properties without a decorator,
`forbidNonWhitelisted` answers 400 for them instead, `transform` turns the JSON
into an instance of the DTO class.

Validation rules sit in the DTO even where the database has its own
constraint: `@MaxLength(120)` next to `@db.VarChar(120)` gives the client a 400
with the field name instead of a 500.

**Optional is not the same as nullable.** `@IsOptional()` lets `null` through
as well. Fields that may be left out but must not be `null`, such as
`servings`, use `@ValidateIf((_, value) => value !== undefined)` instead.
`UpdateRecipeDto` is built with
`PartialType(CreateRecipeDto, { skipNullProperties: false })` for the same
reason.

## Dependency audits

The root `package.json` pins two transitive packages with `overrides`, because a
parent pins a vulnerable version exactly and no update can reach the fix:

- `minimatch` `^11.0.4`, pulled by `@nestjs/cli`. Build tooling only; `npm run
  build` is the check, since it is a major version jump.
- `effect` `3.22.1`, pulled by `prisma` through `@prisma/config`
  (GHSA-7589-6fvf-x4pw).

Remove an override once the parent depends on the fixed version itself, and
check each one after `npm update`: an override holds the version against every
future update. `npm ls` may print `invalid` next to an overridden package; the
install is still correct.

`allowScripts` lists the packages that may run install scripts, each pinned to
the version whose script was read. After an update, `npm install-scripts ls`
lists it again; read the new script, then `npm install-scripts approve <pkg>`.

Never run `npm audit fix --force`: it downgrades `prisma` to 6.x. `npm audit
--omit=dev` is unreliable in a workspaces monorepo; `npm ls <package>` shows
whether a finding reaches the application or only build tooling.

On the .NET side `RecipeApi.csproj` sets `NuGetAudit` to `true` and
`NuGetAuditMode` to `all`, so every restore checks transitive packages too. On demand:
`dotnet list package --vulnerable --include-transitive`.
