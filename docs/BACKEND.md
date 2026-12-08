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

There is no test runner at the moment. Jest came with the Nest scaffold and was
removed before any real test existed, together with its unfixed `deepmerge`
advisory. The runner is chosen with the first test ticket; Nest relies on
`emitDecoratorMetadata`, so Vitest or `node:test` would need swc.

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

The split pays off when the data source changes: turning a service method into
a Prisma query leaves its controller untouched. New folders are created with
`npx nest g module <name>` from inside `apps/api`, which also registers the
module in `src/app.module.ts`.

The API is compiled to CommonJS. `apps/api/tsconfig.json` sets
`"module": "nodenext"`, which defers to the `type` field of the nearest
`package.json`; since none is set, the emitted output is CommonJS and relative
imports are written without a file extension.

A doc block says what a declaration is or does, in one sentence — never why.
The reasoning lives in the README and in `docs/`, so there is one version of it
that cannot drift from a second copy in the code.
A self-explanatory interface gets no block at all. Where a block exists, it sits
directly above the declaration, not above the imports: TypeScript attaches the
text to the symbol, so hovering `PrismaService` anywhere in the editor shows it
without opening the file. The .NET backend follows the same rule with
`/// <summary>`.

## CI

[`.github/workflows/ci.yml`](../.github/workflows/ci.yml) runs on every push and
pull request. It starts a PostgreSQL 18 service, builds both backends, applies
the migrations, starts both APIs and runs `npm run compare`, which seeds before
each run itself. On failure it prints both server logs.

The service mirrors the local `db-test` container: user and password `test`,
database `recipe_test`, host port 5433. It has to — `db:seed` sets
`DATABASE_URL` to `config.testDb` from `package.json` and overrides whatever the
job sets, so a service on any other port would leave `compare` without a
database. The workflow needs no repository secrets.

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

A diverging write side stores the same ingredient twice without the unique
index noticing, so these cases are meant to run against both backends in CI.

## DTOs, mappers and validation

No Prisma row ever leaves a service. Each feature folder holds a `dto/` folder
and a mapper, and the three shapes involved are deliberately different:

| | Prisma model | Response DTO | Request DTO |
|---|---|---|---|
| Describes | how a row is stored | what the API returns | what a client may send |
| `ingredient.id` | ✓ | ✓ | —, Postgres assigns it |
| `ingredient.nameNormalized` | ✓ | — | —, the service derives it |

`RecipeDetailDto` shows why this is not busywork: it exposes a field called
`ingredients` that exists in no table. In the database the relation is called
`recipeIngredients` and the ingredient name sits one table deeper; the mapper
pulls it up and converts `amount` from a Prisma `Decimal` to a plain number,
which would otherwise serialise as a quoted string. The join row's own `id` and
`recipeId` are dropped: neither means anything outside the database. The list DTO drops
`instructions` entirely so the overview stays small as the recipe count grows.

Each mapper derives its input type from the same `select` or `include` constant
the service queries with — `Prisma.RecipeGetPayload<{ select: typeof
recipeListSelect }>` — so a column removed from the query becomes a compiler
error in the mapper rather than an `undefined` in a response.

**Response DTOs are interfaces, request DTOs are classes.** That is not a style
choice. `main.ts` registers a global `ValidationPipe`:

```ts
app.useGlobalPipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }),
);
```

A pipe runs between the request and the controller method: it receives the raw
value, returns the value the parameter will hold, or throws. `ParseUUIDPipe` on
`GET /recipes/:id` is the same mechanism in its smallest form.

The `class-validator` decorators — `@IsString()`, `@MaxLength(120)` — do not
check anything by themselves. They register metadata, and the pipe is what calls
`validate()` and reads it. To know *which* class to validate against, the pipe
reads the declared type of the parameter, which the compiler emits thanks to
`emitDecoratorMetadata`. An interface is erased at compile time and leaves
nothing to read, so a request DTO written as an interface would be waved
through unchecked. Response DTOs are never validated and stay interfaces.

The three options each buy something specific. `whitelist` drops properties that
carry no validation decorator, so a client cannot smuggle in an `id`.
`forbidNonWhitelisted` turns that silent drop into a 400 naming the field, which
is the difference between debugging a typo and not noticing it. `transform`
turns the parsed JSON into a real instance of the DTO class, which is what
nested DTOs and type coercion need.

Validation rules belong in the DTO even where the database has its own
constraint. `NOT NULL` forbids `NULL`, not `""` — a minimum length is an API
question. `@MaxLength(120)` mirrors `@db.VarChar(120)` on purpose: the database
protects itself, the DTO tells the client what is allowed, and the difference
shows up as a 400 with a field name instead of a 500 with a database error.

**Optional is not the same as nullable.** `@IsOptional()` skips every other rule
when a value is `undefined` *or* `null`. That is right for a column that may be
empty — `"description": null` clears the description — and wrong for one that
should not be: `"servings": null` would pass validation and be stored as
`NULL`. The column itself is nullable since the `20261012120359_update`
migration, so only the DTO keeps the value out. Such fields use
`@ValidateIf((_, value) => value !== undefined)` instead: a missing value is
skipped, `null` is validated and rejected with a 400. `UpdateRecipeDto` is built
with `PartialType(CreateRecipeDto, { skipNullProperties: false })` for the same
reason — the option makes `PartialType` add that `@ValidateIf` rather than
`@IsOptional` to every field it turns optional.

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
