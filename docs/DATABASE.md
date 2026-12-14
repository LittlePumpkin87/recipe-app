# Database — PostgreSQL and Prisma

Schema conventions, migrations, seed data, and running the database container.

## Naming convention

Models are PascalCase and singular in the schema (`Recipe`), fields are
camelCase. In Postgres everything is snake_case, produced by `@@map` on models
and enums (`@@map("unit")`) and `@map` on multi-word columns. Enum values are
English; the frontend shows the display form.

<a id="prisma-and-migrations"></a>

## Prisma and migrations

The schema lives in `apps/api/prisma/schema.prisma`, migrations in
`apps/api/prisma/migrations/`.

```bash
cd apps/api

npx prisma migrate dev --name <name>   # create and apply a migration
npx prisma migrate dev --name <name> --create-only   # write the SQL only, apply later
npx prisma migrate deploy              # apply existing migrations (production)
npx prisma db seed                     # wipe and rewrite the development data
npx prisma studio                      # browse and edit data in the browser
npx prisma validate                    # check the schema
npx prisma format                      # format and complete relations
```

**These are the only commands run from inside `apps/api`.** Everything else uses
`-w api` from the root. `apps/api/prisma7.config.ts` loads the `.env` from the
repository root.

**Run from `apps/api`, these commands use `recipe`.** They read `DATABASE_URL`
from `.env`. The root scripts `db:migrate`, `db:seed` and `db:studio` set it to
the test database first, see [Two databases](#two-databases). Typed by hand,
`npx prisma db seed` empties the bulk import.

**Read a migration that touches existing data before it runs.** `--create-only`
writes the SQL file without applying it; read it, then run `npx prisma migrate
dev`. Running `--create-only` a second time applies the first migration and
writes an empty one next to it; delete an empty migration before it is applied.

**Migration files are committed.** Prisma writes plain SQL into
`prisma/migrations/<timestamp>_<name>/migration.sql`; the applied history is in
the `_prisma_migrations` table.

**The generated client is not committed** (`apps/api/src/generated/prisma`).
Since Prisma 7, `prisma migrate dev` no longer regenerates it: run
`npx prisma generate` after every schema change.

**Prisma 7 connects through a driver adapter.** `@prisma/adapter-pg` gets
`DATABASE_URL` from `ConfigService.getOrThrow` in
`apps/api/src/prisma/prisma.service.ts`; the `datasource` block in
`schema.prisma` has no `url`. Keep `@prisma/adapter-pg` and `@prisma/client` on
the same version. `pg` comes with the adapter and is not a direct dependency.

### Seeding

`prisma/seed.ts` fills an empty database with development data. It is registered
in `prisma7.config.ts` under `migrations.seed` and runs via `npm run db:seed`
from the root, against `recipe_test`.

**It is destructive.** Every run empties `recipe_ingredient`, `recipe` and
`ingredient` (`ingredient_alias` cascades) and writes the same recipes again.
It refuses to run unless `DATABASE_URL` points at `localhost` or `127.0.0.1`.

**It is development data only.** Real recipes arrive through `POST /recipes`,
the [bulk import](IMPORT.md) and, from V3, the URL importer.

The seed first loads the ingredient catalog
(`apps/api/prisma/ingredient-catalog.json`) through the same `loadIngredients`
the importer uses, then resolves each ingredient like `POST /recipes` does and
writes the recipes with their join rows, all in one `$transaction`
(`timeout: 60_000`). Every call inside goes through `transactionClient`.

**`prisma format` completes as well as formats:** it adds missing relation
fields but never sets `onDelete`. Run it after writing your part of the schema.

### Prisma Studio

```bash
npm run db:studio                      # recipe_test
cd apps/api && npx prisma studio       # recipe, from .env
```

Opens a browser UI on `http://localhost:51212`. Relations show as links, `unit`
as a dropdown of the enum.

`id`, `created_at` and `updated_at` have database defaults, and `updated_at` is
set by triggers, so a hand-written `INSERT` or `UPDATE` in psql behaves like an
edit in Studio.


## Working with the database

The database runs in a container. Its data lives in the named Docker volume
`pgdata` and survives container restarts. Both containers publish their port on
`127.0.0.1` only, so no other device in the network can connect.

```bash
docker compose up -d db                            # start
docker compose stop db                             # stop, keep data
docker compose logs db                             # inspect logs
docker compose exec db psql -U recipe -d recipe    # SQL shell inside the container
docker compose down -v                             # stop and DELETE all data
```

`docker compose down -v` is the way to start over from an empty database. It
removes both volumes, `pgdata` and `pgdata-test`.

### Two databases

| Container | Database | Host port | Volume | Holds |
|---|---|---|---|---|
| `db` | `recipe` | 5432 | `pgdata` | real data, the bulk import |
| `db-test` | `recipe_test` | 5433 | `pgdata-test` | development data from the seed |

Every script used only during development runs against `recipe_test`; the
README lists which script uses which database.

The root scripts put `DATABASE_URL=$npm_package_config_testDb` in front of the
command; npm fills in `config.testDb` from `package.json`. A variable that is
already set wins over `.env` everywhere it is read: `dotenv` in
`prisma7.config.ts` and `seed.ts`, `ConfigModule` in NestJS, `DotNetEnv` with
`NoClobber()`.

`db-test` has the fixed credentials `test`/`test`; it holds nothing but seed
data. `npm run db:test` starts the container with `--wait` (returns once it is
healthy) and then applies the migrations.

```bash
psql "postgresql://test:test@localhost:5433/recipe_test"
docker compose exec db-test psql -U test -d recipe_test
```

### Connecting from the host

This is the path the API uses, and the one worth verifying after any change to
`.env` or `docker-compose.yml`:

```bash
psql "postgresql://recipe:<password>@localhost:5432/recipe"
```

```sql
SELECT version();          -- must report 18.x, i.e. the container, not a local server
\conninfo                  -- shows host, port and user of the current connection
```

Note that `docker compose exec db psql ...` connects from inside the container
and therefore does **not** verify the published port, the password in
`DATABASE_URL`, or anything else the API depends on.

Do not install the `postgresql` package to get a client — it brings a server
that binds to port 5432 and will collide with the container. Install
`postgresql-client` instead.

### Timestamps

`created_at` and `updated_at` are `timestamptz(3)`: an exact moment, stored as
UTC and shown in the time zone of the connection (`2026-09-11 09:43:05+00` in a
UTC session, `2026-09-11 11:43:05+02` in Berlin). The API sends UTC
(`"2026-09-11T09:43:05.123Z"`); the frontend converts it to local time.

Something that happened (created, edited) gets `timestamptz`; something planned
for a day, such as a V2 meal plan entry, gets `date`.

### Things that will bite you

**Credentials are only applied to an empty volume.** `POSTGRES_USER`,
`POSTGRES_PASSWORD` and `POSTGRES_DB` are evaluated by the image only during
first-time initialisation. Changing them in `.env` afterwards has no effect and
results in `password authentication failed`. Remove the volume with
`docker compose down -v` to re-initialise.

**Port conflicts.** If 5432 is already in use, set `POSTGRES_PORT` in `.env` to
a free port and update the port inside `DATABASE_URL` to match.

**The volume is mounted at `/var/lib/postgresql`, not at `.../data`.** From
version 18 on, the image stores data in `/var/lib/postgresql/18`. Guides that
show `.../data` are written for version 17 and earlier.

To confirm the data actually lands in the volume:

```bash
docker compose exec db ls -la /var/lib/postgresql   # should contain a "18" directory
```

### Backups

Run `pg_dump` inside the container rather than on the host:

```bash
docker compose exec db pg_dump -U recipe -d recipe > backup.sql
```

Inside the container, the `pg_dump` version always matches the server.

Restore with:

```bash
docker compose exec -T db psql -U recipe -d recipe < backup.sql
```

`npm run db:backup` and `npm run db:restore` run these two commands. The dump
holds the tables and the migration history, so restore into a database without
tables: `docker compose down -v`, `npm run db:up`, then restore, without
`db:deploy` in between. `down -v` empties `recipe_test` as well; `npm run
db:test` and `npm run db:seed` fill it again.
