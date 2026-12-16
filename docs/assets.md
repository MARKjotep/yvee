# Browser asset and CSS deployment policy

Yvee currently consumes assets through ordinary browser URLs. The initial client module is configured by `Yvee({ client })` and `base`; route and region CSS is expressed through the existing head `css`/`elements` configuration. The router stages a new page's head, waits for its linked stylesheets, and then commits it. Keep those explicit head links as the deployment contract. No CSS manifest or new package entrypoint is part of this policy.

### Experimental explicit region preload

An application may explicitly preload one configured lazy region when it has a
clear user action that makes the destination likely:

```ts
import { preloadRegion, type Page } from "yvee";

async function warmAnalytics(page: Page, signal: AbortSignal) {
  await preloadRegion(page, "analytics", { signal });
}
```

`preloadRegion` is experimental. It shares the page-lifetime region module
promise used by navigation and hints only literal `head.css` URLs and
`head.link` entries whose `rel` includes `stylesheet`. It does not invoke a
function-valued `head`, render the region, run scripts, fetch app data, or
change route state, history, or the active head. Each call hints up to eight
unique stylesheet URLs by default and accepts `maxStyles` up to a hard limit of
16. An `AbortSignal` stops waiting and prevents hints that have not started;
native `import()` network transfer itself cannot be cancelled. Preloading is
always opt-in: Yvee does not scan links or the viewport and does not start
implicit or app-wide prefetching.

Yvee does not implement automatic intent/viewport prefetching or inspect
constrained-network settings. Applications that call the helper should choose
the trigger, avoid sensitive or side-effectful regions, and skip warming when
their own network policy calls for it. The demo's “Route prefetch” setting is a
non-persisted placeholder, not an implemented trigger or policy.

## Bun application asset recipe

This is a copyable application build for apps that manage their own asset
layout. The Yvee CLI has its own exact generation manifest. This recipe instead
chooses one mount, keeps the emitted tree together, and deliberately loads
imported CSS as files rather than bundling them.

```ts
const result = await Bun.build({
  entrypoints: ["src/client.ts"],
  outdir: "dist/client",
  target: "browser",
  format: "esm",
  splitting: true,
  publicPath: "/app/",
  loader: { ".css": "file" },
  naming: { asset: "[name]-[hash].[ext]" },
});
if (!result.success) throw new AggregateError(result.logs, "Browser build failed");
export {};
```

Use `publicPath: "/"` for the root or the actual nested mount, with a trailing
slash. Publish the complete generated output tree as a unit. Preserve relative
paths through it and verify that asset URLs match the host's mount.

With file-loaded CSS, a rule such as
`url("./greenhouse.svg")` is not rewritten to the hashed output path. When the
same SVG is imported from JavaScript and emitted under its hashed name, the
unchanged CSS URL can return 404. T558 recorded the
original 404 in a local browser fixture. The current fixture uses the app-owned
copy workaround verified in T678. The app can preserve this URL by copying the
referenced source file beside the emitted stylesheet, at the path implied by
the relative CSS URL. For the fixture above, whose stylesheet is emitted at the
output root, the post-build step is:

```ts
import { copyFile } from "node:fs/promises";
import { join } from "node:path";

await copyFile(
  join(process.cwd(), "src/greenhouse.svg"),
  join(process.cwd(), "dist/client/greenhouse.svg"),
);
```

Serve this copied file at the configured public path (for example,
`/app/greenhouse.svg`) and keep it revalidated with `no-cache`: it has a stable
name and is not part of the content-hashed asset set. Repeat the copy for
each file-backed CSS URL, preserving its path relative to the emitted
stylesheet. The included fixtures verify this app-owned copy and browser
decode; they do not verify automatic CSS URL rewriting. Automatic CSS URL
rewriting is not supported by this file-loader recipe. The CSS bundler path is separate.

Apply cache policy in the application host, not in Bun or Yvee. A host can
recognize only its emitted hashed asset URLs and use:

```ts
function cacheControlFor(pathname: string, immutableAssetPaths: ReadonlySet<string>): string {
  return immutableAssetPaths.has(pathname)
    ? "public, max-age=31536000, immutable"
    : "no-cache"; // In particular, mutable HTML and route documents revalidate.
}
```

Populate `immutableAssetPaths` from an application-owned build/deployment
manifest containing the exact emitted URLs verified as content-hashed. Do not
infer immutability from a filename suffix: names such as `user-profile.html`
or `site-logo.png` can contain a hyphen without a content hash. Every URL
missing from the allowlist uses revalidation (`no-cache`), including mutable
HTML, route documents, unknown assets and not-found responses. These are
host-side response headers and are not emitted by Bun or Yvee.

The optional legacy Oven compatibility fixtures are not part of the repository's
package build. Run `bun install --frozen-lockfile` in `test/compat/oven/`
before using them. `bun run scripts/check-oven-app-asset-preset.ts` builds an isolated PNG/SVG/CSS/
WOFF2 fixture for root and nested public paths, checks repeat-build stability
and changed-byte sensitivity for all three assets, exercises explicit
allowlist-based cache policy, and reports whether the CSS file reference
resolves in the emitted graph. Its test-only font comes from
`@fontsource/roboto@5.3.0`; Fontsource attributes the source font as version 51,
copyright 2011 The Roboto Project Authors, under SIL OFL 1.1. The package is a
development dependency and Yvee does not ship that font.
The package README and upstream metadata identify the font source and license:
[Fontsource Roboto README](https://github.com/fontsource/font-files/blob/main/fonts/google/roboto/README.md)
and [Google Fonts Roboto metadata](https://github.com/google/fonts/blob/main/ofl/roboto/METADATA.pb).

`bun run scripts/check-oven-app-asset-browser.ts` serves actual build output
over a temporary local HTTP server and verifies PNG/SVG decode, Roboto WOFF2
loading, MIME and cache headers across Chromium, Firefox and WebKit. It also
probes file-backed CSS URL resolution and reports the pinned legacy fixture's current 404.
These fixtures do not establish behavior on a production provider. Keep
Y09-09 open until the chosen file-URL workflow supports the CSS-reference case and the complete app
acceptance passes.

## CSS ownership

- Put app-wide CSS in the stable base head once. Put page or region CSS in that page or region's head. Reuse a shared URL from the base head instead of repeating the same shared bytes in each route bundle.
- A route transition should retain the base stylesheet and replace the previous route stylesheet. Yvee owns only the links it stages; static links in the original document stay application-owned.
- A staged stylesheet that fails or stalls must not leave the old page head half-replaced. The navigation's stylesheet readiness behavior is covered by `browser/lifecycle.spec.ts`; deployment failures should return a real 404/5xx promptly instead of holding a request open.
- CSS import order within a Bun-produced entry follows the emitted CSS file. Keep reset/tokens before component rules and inspect the output CSS when changing import order. Do not rely on cross-route cascade ordering for route-only styles.

### Keep the previous view if essential CSS is unavailable

Since Yvee 0.3.0, a client Router or Region transition keeps its previously
displayed content and styles by default when a required linked stylesheet
fails or does not load within eight seconds. An explicit `"retain"` still
works and is equivalent to leaving the option unset. To keep the 0.2.x
fallback and allow the destination to render without its stylesheet, set
`app.head({ stylesheetFailure: "continue" });`.

The failed attempt removes staged assets. If Back or Forward caused it,
Yvee returns to the displayed history entry when it can identify that entry
without overwriting the attempted destination. Trying again after recovery
can reach the original destination. A late response from an abandoned
attempt cannot activate that view.

`app.onError(error, url)` receives `YVEE_STYLESHEET_UNAVAILABLE` with reason
`"error"` or `"deadline"` and the attempted URL. Offer a visible retry if
needed, for example by calling `app.history.navigate(url)` from a Retry
button. Yvee does not automatically retry the destination or change direct
SSR and initial hydration. There is no previous view to retain on a fresh load.

App settings flow through page and Region head; a narrower head can override
them. Active `rel="stylesheet"` links (including those from `head.css`) are
required. Mark a supplemental link with `"data-yvee-optional": true` if its
absence should not block navigation. Disabled, alternate, or authored
nonmatching-media sheets do not gate this option. It concerns the linked
stylesheet's load, not the availability of every referenced font or image.

## Build and publish rules

Run `bun run scripts/check-asset-build.ts` after changing route entry structure or CSS imports. It uses the pinned Bun CLI, writes production outputs, external source maps and metafiles under an OS temporary directory, prints raw Bun output and per-file raw/gzip sizes, then removes the directory.

The current fixture shows that two route entries share a JavaScript chunk, while Bun emits `route-a.css` and `route-b.css` with the shared CSS duplicated. The emitted rule order is `:root`, `@font-face`, `.asset-shared`, then the route rule, then the lazy rule. Each route CSS also contains its dynamic import's CSS, and Bun emits a separate small lazy CSS artifact as well. `--css-chunking` made no observable difference in this fixture under Bun 1.4.5. Do not infer that route CSS is automatically deduplicated or that dynamic CSS is fetched only on demand. Use the explicit shared base stylesheet policy above until a future mapping design has measured benefit, specified load/ownership semantics, and owner approval.

Publish the complete output set from one build together: entry modules, shared and dynamic chunks, CSS, and referenced assets. Keep hashed chunks available long enough for already-open pages to finish using their old entry module; deploy atomically so a new entry cannot point at a not-yet-published chunk. Serve JavaScript as JavaScript, CSS as `text/css`, SVG as `image/svg+xml`, and fonts with their corresponding font MIME type. Preserve the generated relative tree, or set Bun's `--public-path` to the deployment prefix. Root, nested-base and CDN prefixes must all resolve both static URLs and relative chunk/CSS asset URLs against the location from which their referring file is served. Avoid rewriting only the entry URL while leaving its relative chunk tree behind.

The browser fixture serves a real Bun split build from memory, including its generated entry and dynamic chunks. It loads that graph under root, nested and routed CDN prefixes, then confirms stale script and missing stylesheet requests return 404 and trigger browser errors. It also records the two-route head requests and confirms an explicitly shared stylesheet is requested once. This checks URL resolution and browser failure behavior; it does not validate every hosting provider's cache policy, MIME configuration, CSP, real font decoding, or external CDN deployment/CORS configuration.

## Reproduced Bun 1.4.5 evidence

The fixtures are in `browser/fixture/assets/`. A minimal browser entry produced a 94-byte JS file (98 gzip) and a 394-byte CSS file (299 gzip). Two split routes produced 325-byte entry JS files (231/234 gzip), one 588-byte shared JS chunk (454 gzip), and 82-byte lazy JS chunks (95 gzip each; compression overhead exceeds these tiny inputs). Route CSS was 439 bytes each (334 gzip), with 23-byte lazy CSS files (43 gzip each). External source maps were emitted for JS. CSS `url()` assets were inlined as data URLs. A representative SSR entry bundling the current source produced 70,522 bytes (22,074 gzip), plus a 301,777-byte external map (75,997 gzip).

Isolated browser-target builds measured these optional entries, including their shared chunks: request 4,396 bytes (2,123 gzip); cookie 428 (367); websocket 8,160 (3,158); streams 1,374 (813); platform storage 2,879 (1,123); core storage 1,491 (720); IndexedDB 6,222 (2,250). These values are per-entry isolated weights and must not be summed as a combined application size because shared chunks are counted in each dependent entry. They are diagnostic fixture sizes, not release budgets.

Re-run the script on the project's pinned Bun version before comparing results. Production outputs are minified; source maps and metafiles are evidence only and should not be served as application assets unless the deployment deliberately publishes them.
