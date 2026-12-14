# Frontend — Angular

Workspace, server-side rendering, the shared component library, and the
commands to run, build and test the Angular application.

## Workspace

The frontend is an npm workspace named `frontend`, generated with Angular CLI
22.3.0. It is a single Angular application, not a library, and Angular's
multi-project layout (`projects/`) is not used: the npm workspaces already make
the repository a monorepo.
Component selectors start with `recipe-`, set as `prefix` in
`apps/frontend/angular.json`. Run its scripts from the repository root using
the `-w` flag:

```bash
npm run start -w frontend        # development server on http://localhost:4200/
npm run build -w frontend        # production build into apps/frontend/dist/
npm run watch -w frontend        # development build, rebuilt on every change
npm run test -w frontend         # unit tests with Vitest
npm run serve:ssr:frontend -w frontend   # serve the build through the Node server on port 4000
npm install <pkg> -w frontend    # add a dependency to the frontend, not to the root
```

The development server reloads the page whenever a source file changes.

Always pass `-w frontend` when installing. npm workspaces hoist packages into
the root `node_modules`, so an import can resolve even though the dependency is
not declared in `apps/frontend/package.json`.

## Server-side rendering

The application is rendered on the server (Angular SSR). `npm run build -w
frontend` writes two folders to `apps/frontend/dist/frontend/`: `browser/` with
the files the browser loads, and `server/` with a Node server built on Express
(`src/server.ts`). `serve:ssr:frontend` starts that server; it listens on the
port in the `PORT` environment variable, or on 4000.

Which route is rendered when is set in `src/app/app.routes.server.ts`. At the
moment every route (`**`) is prerendered: its HTML is produced once at build
time, not on every request.

## Calling the API

The app calls the API on its own origin under `/api`, e.g. `/api/recipes`.
During development the dev server forwards these requests to the NestJS API on
`http://localhost:3000` and strips the `/api` prefix. The rule is in
`apps/frontend/proxy.conf.json`, registered as `proxyConfig` under `serve` in
`angular.json`. To develop against the .NET API, change `target` there. Once
the app runs under Docker Compose, nginx will take over this role.

## Services and mappers

| Service | Holds |
|---|---|
| `RecipeService` | `/api/recipes` |
| `IngredientService` | `/api/ingredients` |
| `NavigationService` | every link list of the app, as constants |
| `LanguageService` | the current language, stored in a cookie so the server renders in it |

- Services read with `httpResource` and write with `HttpClient`.
- Services return API data as it arrives. Each component has its own mapper
  that turns it into the component's input; for a library component, that is
  the library's interface.
- Both backends return the same success bodies, so one mapper serves both.

## Component library

Components that other projects use as well come from `pumpkin-library`, a
separate repository (`github.com/LittlePumpkin87/pumpkin-library`). Its
components are built and checked in the library's own showcase app, not here.
This app only installs a released version.

### Installing and updating

The library is not published to a registry. Every version is a `.tgz` file
attached to a GitHub release, and `apps/frontend/package.json` points at that
file:

```json
"pumpkin-library": "https://github.com/LittlePumpkin87/pumpkin-library/releases/download/v0.0.4/pumpkin-library-0.0.4.tgz"
```

npm 12 refuses dependencies given as a URL unless told otherwise. `.npmrc` in
the repository root sets `allow-remote=root`: URLs are allowed for the
dependencies declared in this repository's own `package.json` files, not for
packages that a dependency pulls in.

To update, install the URL of the new release:

```bash
npm install https://github.com/LittlePumpkin87/pumpkin-library/releases/download/v<version>/pumpkin-library-<version>.tgz -w frontend
```

There is no "latest" URL on purpose. `package-lock.json` stores a hash of the
file, and `npm ci` aborts with `EINTEGRITY` as soon as the file behind a URL
changes. For the same reason a release is never replaced: every change to the
library gets a new version.

### Using components

Everything can be imported from `pumpkin-library`; each component also has its
own entry point, such as `pumpkin-library/icon` or `pumpkin-library/link`.
Library selectors start with `pumpkin-lib-`, the app's own with `recipe-`.
Inputs take the library's interfaces (`CTA`, `Icon`); turning API data into
them is the app's job.

### Colors

The library has no colors of its own. Its styles read ten CSS custom
properties, which the app sets on `:root` in `src/styles.css`:

`--color-background-primary`, `--color-background-primary-transparent`,
`--color-background-secondary`, `--color-background-accent`, `--color-primary`,
`--color-secondary`, `--color-accent`, `--color-text-light`,
`--color-text-dark`, `--color-shadow`

They are a plain `:root` block, not Tailwind's `@theme`. Tailwind 4 only emits a
theme variable it sees used in this app's own source, and the library's compiled
styles in `node_modules` are not part of that scan.

### Icons

The icon component uses Font Awesome Free. Its fonts and stylesheet ship inside
the library, and `angular.json` loads the stylesheet next to the app's own:

```json
"styles": ["src/styles.css", "../../node_modules/pumpkin-library/_fontawesome.scss"]
```

The path starts at `apps/frontend/`, because npm workspaces install the library
into the root `node_modules`. The fonts become part of the build; nothing is
loaded from a CDN at runtime. Font Awesome Free's licences (icons CC BY 4.0,
fonts SIL OFL 1.1, code MIT) are listed in the library's README.

## Generating code

The Angular CLI's generators run through the workspace's `ng` script. Arguments
for `ng` follow after `--`:

```bash
npm run ng -w frontend -- generate component <name>
npm run ng -w frontend -- generate --help    # list every schematic
```

## Tests

Unit tests run with Vitest, which came with the Angular CLI scaffold. There is
no test yet: the scaffold's `app.spec.ts` was removed, and tests are written
once the components exist. The CLI ships no end-to-end test framework; none is
set up.
