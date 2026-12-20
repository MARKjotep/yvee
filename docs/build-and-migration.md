# Build and migration notes

Yvee is published as an ESM package with the `yvee` root entry and the
`yvee/jsx-runtime` and `yvee/jsx-dev-runtime` automatic JSX subpaths. The
manifest currently lists no runtime dependencies. Import application APIs
from `yvee`; do not rely on repository source aliases such as `@/core/...`.
See [getting started](getting-started.md#install) for install and TSX setup,
and [API reference](api-reference.md) for the exported names.

## Consumer build choices

A consumer needs a TypeScript/TSX transform configured for Yvee's JSX runtime
and a build that includes Yvee's browser code in the client bundle. The Yvee
CLI provides a Bun application preset; other bundlers and adapters remain
application-owned.
The repository's checks do not establish compatibility with application
bundlers or framework integrations generally. Treat a consumer-selected build
system as unverified until the application's own package-entry and deployment
checks pass; do not infer support for a tool from the package build below.

`builder.ts` is the package build. It uses one direct `Bun.build` call for
all split runtime entries, followed by `tsc` declaration emission and Rollup
declaration bundling. Shared classes keep the same runtime identity across
entrypoints. The package build does not require Oven. CI pins Bun 1.4.5;
see the [support policy](support-policy.md). The application CLI is a separate
binary. The package build holds an exclusive workspace lock and leaves the previous
output in place until a new build has passed its checks. This is local build
coordination, not a zero-downtime deployment or concurrent reader guarantee.
Project scripts in `package.json` include:

- `bun run build` runs `bun builder.ts`.
- `bun run test` runs the Bun test suite.
- `bun run test:types` checks the consumer TypeScript fixture.
- `bun run test:browser` runs the configured Playwright projects.

For the complete local acceptance gates, use the commands recorded by the
project's current task or CI instructions; individual configured suites do not
prove compatibility with arbitrary consumer bundlers.

### Checked package paths

The packed-consumer gate builds a package copy, creates an npm tarball, and
installs that tarball with both npm and Bun. It checks automatic and classic
JSX types, NodeNext and Bundler TypeScript resolution, and a Node ESM import
from the npm-installed tarball. It also runs Bun imports, server-side rendering,
and JSX rendering from the Bun-installed tarball. These are repository fixture
checks, not application framework integrations or a declared Node.js runtime
range. See the [packed-consumer check](../scripts/check-packed-consumer.ts).

The published Yvee package excludes `.map` files and `sourceMappingURL`
references. The packed-consumer gate checks the package contents for both.
This applies to the release artifact, including code, declarations and styles;
private source maps generated for a consumer's own deployment are separate
from Yvee's package and remain that deployer's choice. Keep any such maps in
the consumer's private release process rather than adding them to the Yvee
package.

A separate platform-bundle check uses Bun's bundler to make server-target and
browser-target ESM builds from fixtures importing installed tarballs, with
each tarball installed through npm and Bun. It inspects the emitted graphs and
checks that the package's server and browser entrypoints stay separated. This
is evidence for those Bun build fixtures only; it does not test npm's bundler,
other consumer bundlers, or browser execution of the emitted fixtures. See the
[platform-bundle check](../scripts/check-platform-bundles.ts).

### Measure the first usable route from a packed CLI

The platform check defaults to a scratch build. To check a **trusted local tarball**
instead, pass its expected SHA-256 along with the file. Add `--report` for the
split-versus-mirrored browser matrix. Use an unused JSON filename in an existing
private directory. This runs the installed CLI and requires local Chromium for
Playwright. It does not install browsers, deploy an app or rewrite the checkout's
`dist/`.

```sh
bun run scripts/check-platform-bundles.ts \
  --tarball "$TARBALL" --sha256 "$YVEE_TARBALL_SHA256" \
  --report "$REPORT_PATH"
```

If the checkout is the source of that exact archive, add `--verify-source` to
build it in isolation and match the emitted JS digests before recording library
source attribution. Omit that flag when measuring an old archive against a new
checkout. With no tarball, `--report` can measure a new scratch candidate.
The script checks each installed member after offline npm and Bun installs.
**Bun bundles both cases**; this is not an npm-versus-Bun bundler test.

The fixture uses the same nested page, TSConfig paths, file-mode CSS, keyed list,
lazy view and guarded regions at `/` and `/portal`. A fresh Chromium context
checks SSR button identity through hydration, styles, a working counter and the
next lazy region. The normal CLI build and its diagnostic repeat must agree on
asset digests and observed URL sets. The report separates entry, cold JS, CSS,
HTML, incremental region, full public JS and private server JS. Compression
is calculated per unique file with gzip level 9 and Brotli quality 9, not a
timed network measurement. Raw metafile contributions are not compressed
savings. No source maps or reports are added to the published package.

For example, with Yvee 0.2.6, Bun 1.4.5 and Chromium 159.0.8154.6, the fixture
produced these first usable JS counts, in bytes:

| Output mode | Mount | Raw | gzip 9 | Brotli 9 |
| --- | --- | ---: | ---: | ---: |
| Split | `/` | 154,090 | 46,745 | 44,077 |
| Split | `/portal` | 154,110 | 46,754 | 44,081 |
| Mirrored universal | `/` | 165,706 | 50,914 | 48,111 |
| Mirrored universal | `/portal` | 165,726 | 50,926 | 48,119 |

These are fixture measurements, not budgets. Split output uses a separate
private renderer; mirrored output serves the same JS used for SSR. Do not
replace a universal renderer with a browser-only entry based on this comparison.

### Troubleshooting package checks

Run these local diagnostics from the repository root:

```sh
bun run build
bun run scripts/check-packed-consumer.ts
bun run scripts/check-platform-bundles.ts
```

If a consumer reports a missing export target or unresolved packed import, first
rebuild with `bun run build`, then rerun the packed-consumer check. That check
builds in temporary scratch space, packs the generated `dist`, and verifies
that relative runtime and declaration imports resolve from the package; it also
rejects source aliases such as `@/…` and source-tree imports. If your
application resolves Yvee to this checkout's `src` or a workspace alias instead
of an installed package, inspect its resolver/alias settings and verify the
resolved package path points into `node_modules/yvee/dist`. The repository
fixtures explicitly check installed tarballs; they do not inspect an
application's custom resolver.

If the platform-bundle check reports a browser graph containing `dist/server.js`
or a server graph containing `dist/browser.js`, inspect imports and use the
explicit `yvee/browser` and `yvee/server` exports where the application needs
those platform-specific facades. Rerun the check to see whether the separation
holds in the supported fixture. These checks use Bun's bundler and local npm/Bun
tarball installs. They do not establish support for another bundler or mean a
hosted CI job has passed. The check scripts remove their temporary scratch
directories when they exit; investigate the first reported diagnostic rather
than relying on generated workspace `dist` files as proof of a successful
packed-consumer path.

No optional compatibility adapter is shipped. An adapter would be separate
integration work only if a concrete target and need are identified; this note
does not promise an adapter or a roadmap commitment.

## TypeScript version coverage

The repository currently pins TypeScript 5.9.3 for its strict consumer and
packed-package checks. Yvee does not declare a public TypeScript compatibility
range, so only 5.9.3 is verified; other compiler versions are not claimed.
The packed gate checks NodeNext and Bundler resolution. Legacy Node10 resolution
and CommonJS `require` consumers are outside the tested support surface.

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

### Application asset recipe

Applications that manage their own output can use the
[Bun application asset recipe](assets.md#bun-application-asset-recipe).
Keep the emitted tree together and set `publicPath` to the deployment mount.
Use exact emitted asset URLs for immutable caching and revalidate mutable
HTML, as shown in the recipe. These are host-side responsibilities. No hosting provider,
CDN, or cache invalidation behavior is implied.

### Optional direct mirrored output (0.2.7)

For an existing HTTP host, mirrored builds default to a managed, atomic
`client/` symlink. If you need a normal output directory instead, set
`clientCleanup` in `yvee.config.json`: `keepExact` matches literal basenames
and `keepSuffix` matches case-sensitive filename endings at any depth.
Only enable it for a dedicated public output directory; unmatched files
are cleared after a successful build. The swap has a brief gap, and
`.yvee/mirrored/direct/client.json` is the default sidecar manifest for
hosts serving direct output. The [CLI guide](../tools/yvee-cli/README.md)
has the full option, path-guard, collision, and rollback details.

For a Bun-linked Yvee package, use the application's installed CLI so
the mirrored builder can recognize the runtime shipped alongside it.
If a dependency resolves outside both `sourceRoot` and the app’s
`node_modules`, check the resolved path reported by the CLI and follow
the [linked dependency guide](../tools/yvee-cli/README.md#linked-dependencies-in-mirrored-builds).

Switching from Oven to the CLI is not itself a size optimization; compare
the same app and Yvee version before attributing a size difference.

## Compatibility and migration

Starting with `0.2.0`, the package `exports` map and the Yvee exports retained
in the documented API inventory after the [Qt extraction](#browser-query-package)
are stable. Their documented signatures, types and behavior form the supported
public contract. This is a stricter-than-usual pre-1.0 promise: a patch release
fixes defects without intentionally changing documented behavior; a minor
release adds backward-compatible APIs or behavior and may deprecate APIs; do
not ship intentional breaking changes in a 0.x release. Reserve incompatible
changes and API removals for `1.0.0` or a later major release. Keep a deprecated
API through at least one subsequent minor release. Security or correctness
emergencies may require an earlier behavior change and must include impact and
migration guidance in release notes.

### Stylesheet recovery migration for 0.3.0

A client Router or Region transition now keeps the previous styled view if a
required linked stylesheet fails or times out. If your app depends on the
0.2.x behavior of opening the destination anyway, add
`app.head({ stylesheetFailure: "continue" })` or set that override on the
affected page or Region. The explicit `"retain"` option still works. Direct
document loads are unchanged. Optional stylesheets do not block navigation in
retain mode. See the
[CSS recovery guide](assets.md#keep-the-previous-view-if-essential-css-is-unavailable)
for reporting and retry.

### Route matching migration for 0.2.0

Yvee route matching follows Rossa 0.2.0. Route params are raw pathname
segments instead of percent-decoded values; decode once at the application
boundary where needed, and handle malformed escapes there. `YveeURL.path`
preserves the parsed `URL.pathname`, including internal repeated slashes and
percent escapes. Matching removes at most one trailing slash before matching
and permits one additional slash, so non-root paths accept zero to two trailing
slashes and root accepts `/`, `//` and `///`. Internal repeated slashes do not
collapse during dispatch. Static Unicode declarations should use the encoded
spelling found in `URL.pathname` (for example, `/caf%C3%A9` for `/café`). Route
URL builders encode each supplied parameter once. These changes can affect
applications that relied on decoded captures, collapsed request slashes, raw
Unicode route declarations, or broader trailing-slash aliases.

The stability inventory covers documented exports across the package export map.
Later additions such as `ErrorBoundary`, `ErrorBoundaryProps`,
`preloadRegion`, and `PreloadRegionOptions` must be visibly marked experimental
or approved for inclusion as stable in the API reference. The typed-routing
exports `defineRoute`, `RouteParamNames`, `RouteParams` and `DefinedRoute` are
also experimental and outside the initial inventory. Source file paths, internal maps and build internals are not
public package paths and can change independently.
Existing classic JSX remains available with `dom` and `frag`; automatic JSX is
the recommended setup for new TSX. Components receive `(props, ...children)`:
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

The migration baseline is the published npm tarball for `yvee@0.1.7` (58,405 bytes;
SHA-256 `81d568027c6186933ae1f6b5de32f1445b9de631417f8316bdd232a02d091a64`;
npm SHA-512 integrity `sha512-+LKo0BfShndSJGl34E9DteqI0dGHgGmVAxJ8GOC9MlRs1YLs6RXN0EYqiVN3thg7QxtxeQbarVF2UDGY1yhG0g==`).
The isolated T606 comparison found that the root runtime surface grew from 87
to 99 exports, with no removed names at the time of that rehearsal. The listed
12 additions below are the stable migration additions. Later v0.2.0 work added
three root runtime names (`ErrorBoundary`, `defineRoute` and `preloadRegion`)
that are experimental and outside the stable inventory; the current packed
source exposes 102 root runtime names. See the
[experimental API list](api-reference.md#public-api-compatibility-and-deprecations).
Added stable names are `ServerOutputLimitError`,
`StateFeedbackError`, `clearScopedElement`, `encodeKeyedListKey`,
`getKeyedListDescriptor`, `isKeyedList`, `keyed`, `registerScopedElement`,
`renderDomWithBudget`, `reserveScopedElement`, `unregisterScopedElement`, and
`validateKeyedListKeys`. The old `yvee` root and `yvee/jsx-runtime` imports resolve;
the current build also exposes importable `yvee/browser` and `yvee/server`
subpaths, which are absent from 0.1.7. The tested same-reference and equal-shaped
state updates, representative rendered HTML, and route registration with base
`/console` matched. This is a bounded runtime rehearsal, not a guarantee for
every consumer or API. See the published-tarball report
and the earlier source-snapshot rehearsal.

## Browser query package

Starting with 0.2.0, import `$`, `Elem`, the `_$` and `$_`
type aliases, and the content-renderer utilities from
[`@yvee/qt`](../packages/qt/README.md). Install it separately when it is
published. Yvee carries zero runtime dependencies. The framework still
exports its element lookup and registry utilities, the `Elements` and
`TagNames` types, and `Toggled`.

Qt's content setters escape values as text by default. For reactive Yvee content,
put the content and its state inside a Yvee render tree. Applications that
supply their own renderer to Qt can configure it with `setContentRenderer`
from `@yvee/qt`.

## 0.2.0 upgrade rehearsal

Use these steps to rehearse an application upgrade with a package built from
a specific checkout.

1. Record the application's current Yvee version, runtime and build commands.
   Commit or otherwise back up its manifest, lockfile, deployment settings,
   and any application data that its own migration scripts may change. Keep
   the currently deployed JavaScript, CSS, and referenced assets available for
   rollback.
2. In a separate application branch or worktree, build and pack the candidate
   from this checkout (`bun run build`, then `npm pack --ignore-scripts`).
   Install that local tarball in the rehearsal application and commit the
   resulting manifest and lockfile changes there. Record the source commit
   alongside the tarball so the rehearsal can be repeated.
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
   The tested candidate matrix is summarized in the [0.2.0 release notes](release-notes-0.2.0.md)
   and the [approved support policy](support-policy.md); that policy does not
   promise compatibility beyond the checks it names.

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
[0.2.0 release notes](release-notes-0.2.0.md).


### Check for regressions in packed route JS

CI and the release-candidate workflow run the pinned split and mirrored fixtures at `/` and `/portal`. To repeat the check with the repository's pinned Bun and Playwright Chromium already installed:

```sh
receipt_dir="$(mktemp -d)"
bun run scripts/check-platform-bundles.ts --report "$receipt_dir/packed.json"
bun run scripts/check-packed-route-budget.ts "$receipt_dir/packed.json"
```

A comparable run must use the same fixture, browser, Bun and compression settings. The guard checks both cold JavaScript and cold plus the first lazy region using per-file gzip level 9 and Brotli quality 9. It allows growth of the larger of 512 bytes or 1% versus the reference in `scripts/packed-route-budget.json`, and no unexplained increase in JS requests. Reproducibility or workload mismatches are separate errors, not size regressions. These are maintainer gates for a fixed workload, not guarantees about every app or network.

The source graph report keeps legacy concatenated measurements and adds estimated route-by-route static closures. The packed fixture reports what the browser requested instead. Use those as separate measurements; an entire output folder, a single entry file, and the first usable route answer different questions.
