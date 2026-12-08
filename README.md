# 🎃 recipe-app — Self-Hosted Recipe & Shopping List

![CI](https://img.shields.io/github/actions/workflow/status/LittlePumpkin87/recipe-app/ci.yml?branch=main&style=for-the-badge&logo=githubactions&logoColor=white&label=CI)

![NestJS](https://img.shields.io/badge/NestJS-E0234E?style=for-the-badge&logo=nestjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![.NET](https://img.shields.io/badge/.NET%2010-512BD4?style=for-the-badge&logo=dotnet&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-2D3748?style=for-the-badge&logo=prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL%2018-316192?style=for-the-badge&logo=postgresql&logoColor=white)
![Angular](https://img.shields.io/badge/Angular-DD0031?style=for-the-badge&logo=angular&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white)
![License](https://img.shields.io/badge/License-AGPL%20v3-4CAF50?style=for-the-badge)

> **Self-hosted, ad-free web application for managing recipes, generating weekly
> suggestions and deriving a shopping list from them.**
>
> A private project for a single household to begin with: no multi-tenancy, no public
> sign-up. Opening it up as a multi-user application is the long-term plan and is already
> designed — see [Multi-user (V4)](docs/DECISIONS.md#multi-user-v4).
>
> It is also a learning project for backend development, which is why the V1 API exists
> **twice**: once in NestJS, once in ASP.NET Core, against the same PostgreSQL database and
> the same contract. CI runs both and compares their answers. Running the application
> needs only one of them; NestJS is the default.

## ✨ Why this exists

Four apps' worth of features, without the four apps:

- a recipe book and a weekly meal plan, like Chefkoch
- a shopping list built from that plan, like Bring!
- random suggestions for when nothing comes to mind, like HelloFresh — minus
  the subscription box
- calories and macros per serving, and what the planned week adds up to, like
  Lifesum — without logging every meal by hand

None of the four is new on its own. The point is that they stop being separate:
the plan is built from your own recipes, the shopping list is built from the
plan, and the nutrition figures come from the same recipes the plan is made of.
Because the plan already knows what is for dinner, the planned meals need no
logging. It is not a full food diary — a snack outside the plan is not counted —
but it answers the question most weeks actually pose.

Free, ad-free, no account required, running on hardware you own.

## 📊 Status

Under development. See [Roadmap](#roadmap) for what is and is not implemented.

## 🧱 Tech stack

| Layer          | Choice                                         |
| -------------- | ---------------------------------------------- |
| Backend        | NestJS, TypeScript                             |
| ORM            | Prisma                                         |
| Second backend | ASP.NET Core, C#, EF Core — same API, optional, [see decisions](docs/DECISIONS.md#second-backend-aspnet-core) |
| Database       | PostgreSQL 18                                  |
| Frontend       | Angular with SSR, standalone components, Tailwind CSS |
| Runtime        | Docker Compose                                 |

## 📋 Requirements

- Node.js 24 (see `.nvmrc`)
- .NET SDK 10 (see `global.json`) — only for the second backend
- Docker with Compose v2
- Python 3 with a venv — only for the ingredient catalog tools, see
  [docs/TOOLS.md](docs/TOOLS.md)
- Optionally a PostgreSQL client (`postgresql-client`, DBeaver, pgAdmin) to
  connect to the database from the host

## 🚀 Getting started

```bash
# For Web connection
git clone https://github.com/LittlePumpkin87/recipe-app
# For SSH connection
git clone git@github.com:LittlePumpkin87/recipe-app.git

cd recipe-app

# 1. Create your environment file
cp .env.example .env

# 2. Generate a database password and put it into BOTH POSTGRES_PASSWORD
#    and the password part of DATABASE_URL in .env
openssl rand -hex 32

# 3. Install dependencies
npm install

# 4. Start the database and create its tables
npm run db:up
npm run db:deploy

# 5. Start the test database; this also creates its tables
npm run db:test

# 6. Fill the test database with development data
npm run db:seed

# 7. Start the API in watch mode
npm run start:nest
```

The API listens on `http://localhost:3000`.

There are two databases. `recipe` (container `db`, port 5432) holds real data
such as the [bulk import](docs/IMPORT.md); `recipe_test` (container `db-test`,
port 5433) holds the development data. Every script used only during
development — `start:*`, `db:seed`, `db:migrate`, `db:studio`, `compare` —
runs against `recipe_test`, so none of them can empty `recipe`. See
[Two databases](docs/DATABASE.md#two-databases).

Step 4 is the one that is easy to miss: `db:up` alone leaves you with a running
but completely empty database. See [Prisma and migrations](docs/DATABASE.md#prisma-and-migrations)
for what `db:deploy` does and why Prisma runs from inside `apps/api` (the
`db:*` scripts change into it for you). All root scripts are listed in the
Scripts section below.

Verify that both databases are up:

```bash
docker compose ps          # db and db-test should report "healthy"
```

### Running the .NET backend instead

The second backend serves the same endpoints from the same database. Only one of
them runs at a time. Steps 1 to 6 above still apply — the databases and their
tables are shared, and Prisma owns the schema either way. Node.js is therefore needed
for the .NET backend too: Prisma applies the migrations, and the seed and the
ingredient catalog are loaded by TypeScript scripts. The .NET API itself runs
without it.

```bash
npm run start:dotnet
```

It listens on `http://localhost:5000`, so it does not collide with the NestJS API
on port 3000. `requests.http` sits in the repository root and is written for
httpYac (VS Code extension `anweber.vscode-httpyac`, npm package `httpyac`). It
takes `{{host}}` from `http-client.env.json`, which defines two environments,
`nest` and `dotnet`. In the editor you pick one with httpYac's environment
switch and send the requests from there.

Run `npm run db:seed` before a full pass: the requests expect the development
data, and a second pass would otherwise hit 409 on ingredients the first one
created.

The file deliberately has no `@host` line: a variable defined in the `.http`
file overrides the environment, and `--var` on the command line does not win
against it either when `--all` is used, as `npm run compare` does.

The port lives in `apps/api-dotnet/Properties/launchSettings.json`. That file is
read by `dotnet run` only — a container ignores it and takes `ASPNETCORE_URLS`
instead.

**Editor support.** The Microsoft C# extension is not available on Open VSX,
because its licence restricts it to official Visual Studio Code builds. VSCodium
users need an alternative; this project uses
DotRush (`nromanov.dotrush` on Open VSX),
which brings its own Roslyn-based language server.

### Running the frontend

```bash
npm run start -w frontend
```

The Angular development server listens on `http://localhost:4200` and reloads
on every change. It does not talk to the API yet; that connection is still
open (#48). All frontend commands are listed in [docs/FRONTEND.md](docs/FRONTEND.md).

### A note on the password

`DATABASE_URL` is a URI, in which `:`, `@`, `/`, `?` and `#` carry structural
meaning. A password containing any of them breaks the connection string unless
it is percent-encoded — and then the same secret would have to be written in
two different spellings inside `.env`.

Generating the password with `openssl rand -hex 32` avoids this: hex output
contains only `0-9a-f`, so the identical literal can be used in both places.
Do not use `openssl rand -base64`, whose alphabet includes `+`, `/` and `=`.

## 📁 Repository layout

This is an npm workspaces monorepo. Every folder under `apps/` is a workspace.
The frontend is a single Angular application, neither a library nor an Angular
multi-project workspace. The reasons are in
[docs/DECISIONS.md](docs/DECISIONS.md#one-angular-application-inside-the-npm-workspace).

```
.
├── apps/
│   ├── api/                # NestJS backend (workspace name: "api")
│   │   ├── prisma/         # schema, migrations, seed.ts, ingredient-catalog.json
│   │   └── src/
│   │       ├── common/             # helpers shared by seed and services
│   │       ├── generated/prisma/   # Prisma client — generated, never edited
│   │       ├── import/             # allrecipes adapter and import script
│   │       ├── prisma/             # PrismaService, global
│   │       ├── recipes/            # feature module
│   │       └── ingredients/        # feature module
│   ├── api-dotnet/         # ASP.NET Core backend (project: RecipeApi)
│   │   ├── Controllers/    # attribute-routed controllers
│   │   ├── Services/       # business logic and the only place queries live
│   │   ├── Dtos/           # response records — one file per resource
│   │   ├── Data/           # RecipeDbContext — scaffolded, plus one partial
│   │   ├── Models/         # entity classes — scaffolded, plus the Unit and Language enums
│   │   ├── Exceptions/     # ApiException (carries its status code) and its handler
│   │   ├── Utility/        # DATABASE_URL → Npgsql, name normalizing, decimal validation
│   │   └── Properties/     # launchSettings.json — local ports only
│   └── frontend/           # Angular application (workspace name: "frontend")
│       ├── public/         # static files, copied into the build as they are
│       └── src/app/        # components, routes, app config
├── .github/workflows/      # ci.yml — builds and compares both backends
├── .config/                # dotnet-tools.json — pins dotnet-ef
├── docs/                   # every .md besides this README, see Documentation below
├── tools/                  # data preparation, catalog tools, CI compare script — see docs/TOOLS.md
├── data/                   # downloaded data sets — gitignored, never committed
├── requests.http           # example requests — tests either backend
├── http-client.env.json    # httpYac environments: nest (3000), dotnet (5000)
├── docker-compose.yml      # local infrastructure
├── global.json             # pins the .NET SDK version
├── .env                    # local secrets — never committed
└── .env.example            # template for .env
```

## ⚙️ Scripts

The root `package.json` holds short scripts for the commands used every day.
The comment names the database each one uses:

```bash
npm run db:up          # recipe       start the Postgres container
npm run db:deploy      # recipe       prisma migrate deploy
npm run db:backup      # recipe       pg_dump into backup.sql (gitignored)
npm run db:restore     # recipe       load backup.sql into an empty database
npm run db:test        # recipe_test  start the test container, then migrate deploy
npm run db:migrate     # recipe_test  prisma migrate dev; add a name with: -- --name <name>
npm run db:seed        # recipe_test  wipe and rewrite the development data
npm run db:studio      # recipe_test  prisma studio
npm run start:nest     # recipe_test  NestJS in watch mode, port 3000
npm run start:dotnet   # recipe_test  ASP.NET Core, port 5000
npm run compare        # recipe_test  seed, send requests.http to both backends, compare
npm run serve:nest     # .env         run the NestJS build from dist/, no watch
npm run serve:dotnet   # .env         run the .NET build without rebuilding
npm run db:generate    # none         prisma generate (the client is gitignored)
npm run db:read        # .env         re-scaffold the EF Core models, reads the schema only
```

Builds run directly: `npm run build -w api` for NestJS, `dotnet build
apps/api-dotnet` for ASP.NET Core, `npm run build -w frontend` for Angular.

The `recipe_test` scripts set `DATABASE_URL` from the `config.testDb` field in
`package.json` in front of the command. A variable that is already set wins
over the `.env` file in Prisma, the seed, NestJS and ASP.NET Core alike, so no
code knows about the test database. `.env` means `recipe`, unless
`DATABASE_URL` is set in the shell, as CI does. `db:migrate` writes the
migration against `recipe_test`; `recipe` gets it with `db:deploy`.

`start:*` is for development, `serve:*` runs the last build, as CI
does. Stopping a container, opening a SQL shell and sending single requests
are left to the editor (Docker and httpYac extensions) or to `docker compose
stop db` and `docker compose exec db psql -U recipe -d recipe`. There is
deliberately no script for `docker compose down -v`, which deletes both
database volumes.

`compare` needs both backends running at the same time; see
[docs/TOOLS.md](docs/TOOLS.md#compare-responsests). The bulk import runs from
the workspace: `npm run import:allrecipes -w api`, see [docs/IMPORT.md](docs/IMPORT.md).

Workspace scripts, code conventions, CI and validation are described in
[docs/BACKEND.md](docs/BACKEND.md), the frontend's in [docs/FRONTEND.md](docs/FRONTEND.md).

## 🗄️ Data model

Four models and two enums (`Unit`, `Language`). The join table carries the amount, the unit and three
presentation fields in addition to the relation, which is why it is written out
explicitly rather than left to Prisma's implicit many-to-many.

```mermaid
erDiagram
    Recipe ||--o{ RecipeIngredient : "has"
    Ingredient ||--o{ RecipeIngredient : "used in"
    Ingredient ||--o{ IngredientAlias : "known as"
```

| Model | Purpose |
|---|---|
| `Recipe` | Title, description, instructions, servings, `prepMinutes` and `totalMinutes`, `language` (default `DE`), optional import provenance. |
| `Ingredient` | Central ingredient list. One row per ingredient in every language, shared across recipes: `nameEn`, `nameEnPlural`, `nameDe`, `nameDePlural` for display (each nullable, at least one set), `nameNormalized` plus `language` as the row's unique key. |
| `IngredientAlias` | Every spelling of an ingredient, per language, normalized: (eier, DE) and (eggs, EN) both point at the row "egg". Unique on (`alias`, `language`). A recipe line is resolved through this table only. |
| `RecipeIngredient` | Join table between the two, carrying `amount`, `unit`, a per-line `note`, a `groupLabel` and the `position` within the recipe. |

Naming, migrations, the seed and working with the container:
[docs/DATABASE.md](docs/DATABASE.md).

## 🔌 API endpoints

V1 only. There is no login, and no endpoint is authenticated. Both backends serve
the same contract.

| Method | Path | Purpose |
|---|---|---|
| GET | `/recipes` | List, with optional `?search=` on the title |
| GET | `/recipes/:id` | Single recipe including its ingredients |
| POST | `/recipes` | Create, including the ingredient list |
| PATCH | `/recipes/:id` | Update; a present ingredient list replaces the old one |
| DELETE | `/recipes/:id` | Delete, `204` without a body |
| GET | `/ingredients` | Autocomplete, `?search=`, capped at 20 results |
| POST | `/ingredients` | Create an ingredient, 409 if the name exists |

How each endpoint works behind the table: [docs/API.md](docs/API.md).

## ⚡ Feature spotlight: one request, one transaction

`POST /recipes` takes a recipe and its whole ingredient list in one request.
Ingredients are named, not referenced by id: for each line the service
normalizes the name, looks it up as an alias in the recipe's language, and
either links the existing ingredient or creates a new one. Ingredients, recipe
and join rows are written in **one transaction**, so a failure halfway leaves
nothing behind — no new ingredient without its recipe. Both backends do the
same, against the same unique indexes. The full walkthrough is in
[docs/API.md](docs/API.md#post-recipes-one-request-one-transaction).

<a id="roadmap"></a>

## 🛠️ Roadmap

**V1** — recipe CRUD, central ingredient list without duplicates, search by
title, mobile friendly, WCAG AA.

**V2** — random weekly suggestions, meal plan, shopping list. Also where
validation in the .NET backend is revisited: V1 uses DataAnnotations, and
FluentValidation is the planned replacement once the rules grow. See
[Validation](docs/DECISIONS.md#validation).

**V3** — recipe import from URLs via schema.org metadata.

**V4** — multi-user operation. Designed, deliberately not built. See
[Multi-user (V4)](docs/DECISIONS.md#multi-user-v4).

**Later** — tags (vegetarian, quick, oven dish) and nutrition figures, both
usable as filters for the random suggestions. See [Nutrition](docs/DECISIONS.md#nutrition). A
photo per recipe, see [Recipe images](docs/DECISIONS.md#recipe-images).

**Build order within V1.** The API gets a second implementation before the
application gets a frontend: the NestJS API is finished first, then rebuilt in
ASP.NET Core, then the Angular frontend follows, and finally Docker Compose.
The CI pipeline that builds both backends and runs the same requests against
each already exists, see [CI](docs/BACKEND.md#ci).
See [Second backend: ASP.NET Core](docs/DECISIONS.md#second-backend-aspnet-core).

## 📄 License

Copyright (C) 2026 Little Pumpkin Design (Jennifer Roob)

Licensed under the GNU Affero General Public License v3.0 — see [LICENSE](LICENSE).

Section 13 of the AGPL requires that anyone interacting with the software over a
network be offered a link to its source. The frontend has no pages yet; every
page will link to the repository once there are pages.

---

## 📖 Documentation

| File | Contents |
|---|---|
| [docs/BACKEND.md](docs/BACKEND.md) | NestJS workspace and code conventions, CI, DTOs, mappers and validation |
| [docs/FRONTEND.md](docs/FRONTEND.md) | Angular workspace: development server, build, server-side rendering, code generation, tests |
| [docs/DATABASE.md](docs/DATABASE.md) | Naming convention, Prisma and migrations, seeding, Prisma Studio, the database container, timestamps, pitfalls, backups |
| [docs/API.md](docs/API.md) | How the endpoints work: the two searches, `POST`, `PATCH` and `DELETE /recipes`, duplicate handling |
| [docs/IMPORT.md](docs/IMPORT.md) | Bulk import of the allrecipes data: steps, counters, how a line is read, what gets skipped |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Every design decision, including the alternatives that were rejected and why — data model, the second backend, nutrition, images, multi-user, and the accepted audit findings |
| [docs/TOOLS.md](docs/TOOLS.md) | Where imported recipe data comes from, its licence, how to reproduce the converted file, the ingredient catalog tools and the CI compare script |
| [requests.http](requests.http) | Example requests, runnable against either backend |
| [http-client.env.json](http-client.env.json) | The two httpYac environments `requests.http` runs in |
