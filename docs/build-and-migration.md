# Build and migration notes

Yvee is published as an ESM package with the `yvee` root entry and the
`yvee/jsx-runtime` and `yvee/jsx-dev-runtime` automatic JSX subpaths. The
manifest currently lists no runtime dependencies. Import application APIs
from `yvee`; do not rely on repository source aliases such as `@/core/...`.
See [getting started](getting-started.md#install) for install and TSX setup,
and [API reference](api-reference.md) for the exported names.

## Consumer build choices

A consumer needs a TypeScript/TSX transform configured for Yvee's JSX runtime
and a build that includes Yvee's browser code in the client bundle. Yvee does
not ship a framework-specific CLI or bundler plugin. The app can use Bun or
another consumer-selected build system that supports its TypeScript, TSX,
module and asset requirements; validate the chosen setup against the actual
package entrypoints and deployment output.

`builder.ts` is this repository's package build script. It uses `@xyrah/oven`
to wrap `Bun.Builder`, bundles the root and JSX facade, then rolls up
TypeScript declarations and copies the wildcard asset declarations. This is a
maintainer build workflow, not a mandatory consumer dependency or required
consumer builder. The `@xyrah/oven` package is currently a development
dependency. The project scripts are defined in `package.json`:

- `bun run build` runs `bun builder.ts`.
- `bun run test` runs the Bun test suite.
- `bun run test:types` checks the consumer TypeScript fixture.
- `bun run test:browser` runs the configured Playwright projects.

For the complete local acceptance gates, use the commands recorded by the
project's current task or CI instructions; individual configured suites do not
prove compatibility with arbitrary consumer bundlers.

## JavaScript and CSS artifacts

Publish and deploy the full output graph from one build: entry modules, shared
and dynamic JavaScript chunks, CSS and referenced assets. Keep relative output
paths intact or configure the public path to match the deployment prefix. CSS
is an emitted file and should remain separately served as CSS; no CSS
aggregation step is required by Yvee. Link shared and page-specific styles
through the documented head configuration. The actual bundler may choose its
own chunk names and output structure, so inspect its output and configure
runtime URLs accordingly. See [assets and deployment](assets.md) for the
verified Bun 1.4.5 fixture and its limits.

## Compatibility and migration

The public package export map is the supported package boundary. Source file
paths, internal maps and build internals can change independently. Existing
classic JSX remains available with `dom` and `frag`; automatic JSX is the
recommended setup for new TSX. Components receive `(props, ...children)`:
children do not appear on `props`. `key` remains an attribute and does not
promise keyed node reconciliation. A changed state-rendered child replaces its
bound subtree; use per-item state bindings when local DOM identity matters.

For state updates, default `State()` uses `Object.is`; use an explicit equality
function when migrating code that expected recursive object equality. `QState`
is deprecated and remains for compatibility. See [state migration notes](state.md#migration-note).
The `eventStream` alias is also deprecated; prefer `eventStreams` for a
dedicated connection. `Stored` and lowercase `renderedDom` remain available,
with preferred alternatives described in [scopes](scopes.md) and
[rendering](rendering.md).

## `$` helper and deferred extraction

The current `$` export is a browser DOM query/wrapper utility, not an alias for
Yvee state or TSX. It accepts a CSS selector string, a `{ id, class }` selector
object, or an existing HTML/SVG element and returns an `Elem` wrapper (or
`undefined` when a query does not match). `Elem` supplies direct class,
attribute, event, content, query and animation operations. It requires DOM
facilities when called; importing the package remains safe in server-like
contexts. This helper remains part of Yvee's current root exports.

A future, deferred proposal considers extracting the `$` helper to a separately
published `@yvee/x` package and reducing code consumers need to include. It has
not shipped: current imports, exports and behavior remain unchanged. Any
future proposal will first measure the package boundary and migration cost,
then define compatibility and rollback before considering removal or shims.
No `@yvee/x` package or migration command is available in this release.

## 1.0 candidate upgrade rehearsal

There is no published or approved 1.0 package to install yet. These steps are
a rehearsal for an application maintainer to run against a locally built
candidate; they are not evidence that a customer application has already been
migrated.

1. Record the application's current Yvee version, runtime and build commands.
   Commit or otherwise back up its manifest, lockfile, deployment settings,
   and any application data that its own migration scripts may change. Keep
   the currently deployed JavaScript, CSS, and referenced assets available for
   rollback.
2. In a separate application branch or worktree, build and pack the candidate
   from this checkout (`bun run build`, then `npm pack --ignore-scripts`).
   Install that local tarball in the rehearsal application and commit the
   resulting manifest and lockfile changes there. Do not use a registry
   version as a substitute: 1.0 is not published. The checkout still produces
   a package marked `0.1.7`, so this rehearses its code and package contents,
   not a future 1.0 version/install workflow.
3. Review imports and compiler settings. The `yvee` root and automatic JSX
   subpaths are the package boundary. For automatic TSX, verify
   `jsx: "react-jsx"` and `jsxImportSource: "yvee"`; classic `dom`/`frag`
   remains supported. Keep `$` imports from `yvee`: its proposed extraction
   has not shipped.
4. Review deprecated API usage. `QState` remains available; migrate only where
   its always-notify behavior is not required, using `State(value, { equals:
   false })` when that behavior is intended. `eventStream` remains available;
   use `eventStreams` for a dedicated connection, checking the credentials
   default difference documented in [Data](data.md). No removal date is set.
5. Run the application's typecheck, tests, production build, and deployment
   smoke checks. Inspect the complete emitted JS/chunk/CSS/asset graph at both
   root and any nested deployment prefix. Serve emitted CSS as CSS; no CSS
   aggregation step is required. The local package and framework gates below
   do not replace these application-specific checks.
6. Record failures and the tested environment before considering adoption.
   The tested candidate matrix is summarized in the [draft release notes](release-notes-1.0-draft.md)
   and the [candidate support policy](support-policy.md); that policy is a
   draft and does not promise compatibility beyond the checks it names.

### Rollback rehearsal

If the application fails its acceptance checks, restore its prior Yvee
dependency and lockfile from the recorded revision, rebuild the prior
application release, and redeploy its matching entry modules, shared chunks,
CSS, and referenced assets as one consistent set. Keep old hashed chunks
available while old pages may still request them. Restore application data
from its backup or use the application's own reverse migration if rehearsal
scripts changed persistent data; Yvee does not automatically reverse
application data changes. Verify the restored deployment with the same smoke
checks. This procedure has not yet been exercised against an existing
application, so rehearse it in a disposable environment before relying on it.

For the candidate scope and evidence, see the
[unapproved 1.0 release-notes draft](release-notes-1.0-draft.md).
