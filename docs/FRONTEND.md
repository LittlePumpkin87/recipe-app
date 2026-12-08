# Frontend — Angular

Workspace, server-side rendering, and the commands to run, build and test the
Angular application.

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
