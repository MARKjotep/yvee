# Browser asset and CSS deployment policy

Yvee currently consumes assets through ordinary browser URLs. The initial client module is configured by `Yvee({ client })` and `base`; route and region CSS is expressed through the existing head `css`/`elements` configuration. The router stages a new page's head, waits for its linked stylesheets, and then commits it. Keep those explicit head links as the deployment contract. No CSS manifest or new package entrypoint is part of this policy.

## CSS ownership

- Put app-wide CSS in the stable base head once. Put page or region CSS in that page or region's head. Reuse a shared URL from the base head instead of repeating the same shared bytes in each route bundle.
- A route transition should retain the base stylesheet and replace the previous route stylesheet. Yvee owns only the links it stages; static links in the original document stay application-owned.
- A staged stylesheet that fails or stalls must not leave the old page head half-replaced. The navigation's stylesheet readiness behavior is covered by `browser/lifecycle.spec.ts`; deployment failures should return a real 404/5xx promptly instead of holding a request open.
- CSS import order within a Bun-produced entry follows the emitted CSS file. Keep reset/tokens before component rules and inspect the output CSS when changing import order. Do not rely on cross-route cascade ordering for route-only styles.

## Build and publish rules

Run `bun run scripts/check-asset-build.ts` after changing route entry structure or CSS imports. It uses the pinned Bun CLI, writes production outputs, external source maps and metafiles under an OS temporary directory, prints raw Bun output and per-file raw/gzip sizes, then removes the directory.

The current fixture shows that two route entries share a JavaScript chunk, while Bun emits `route-a.css` and `route-b.css` with the shared CSS duplicated. The emitted rule order is `:root`, `@font-face`, `.asset-shared`, then the route rule, then the lazy rule. Each route CSS also contains its dynamic import's CSS, and Bun emits a separate small lazy CSS artifact as well. `--css-chunking` made no observable difference in this fixture under Bun 1.4.5. Do not infer that route CSS is automatically deduplicated or that dynamic CSS is fetched only on demand. Use the explicit shared base stylesheet policy above until a future mapping design has measured benefit, specified load/ownership semantics, and owner approval.

Publish the complete output set from one build together: entry modules, shared and dynamic chunks, CSS, and referenced assets. Keep hashed chunks available long enough for already-open pages to finish using their old entry module; deploy atomically so a new entry cannot point at a not-yet-published chunk. Serve JavaScript as JavaScript, CSS as `text/css`, SVG as `image/svg+xml`, and fonts with their corresponding font MIME type. Preserve the generated relative tree, or set Bun's `--public-path` to the deployment prefix. Root, nested-base and CDN prefixes must all resolve both static URLs and relative chunk/CSS asset URLs against the location from which their referring file is served. Avoid rewriting only the entry URL while leaving its relative chunk tree behind.

The browser fixture serves a real Bun split build from memory, including its generated entry and dynamic chunks. It loads that graph under root, nested and routed CDN prefixes, then confirms stale script and missing stylesheet requests return 404 and trigger browser errors. It also records the two-route head requests and confirms an explicitly shared stylesheet is requested once. This checks URL resolution and browser failure behavior; it does not validate every hosting provider's cache policy, MIME configuration, CSP, real font decoding, or external CDN deployment/CORS configuration.

## Reproduced Bun 1.4.5 evidence

The fixtures are in `browser/fixture/assets/`. A minimal browser entry produced a 94-byte JS file (98 gzip) and a 394-byte CSS file (299 gzip). Two split routes produced 325-byte entry JS files (231/234 gzip), one 588-byte shared JS chunk (454 gzip), and 82-byte lazy JS chunks (95 gzip each; compression overhead exceeds these tiny inputs). Route CSS was 439 bytes each (334 gzip), with 23-byte lazy CSS files (43 gzip each). External source maps were emitted for JS. CSS `url()` assets were inlined as data URLs. A representative SSR entry bundling the current source produced 70,522 bytes (22,074 gzip), plus a 301,777-byte external map (75,997 gzip).

Isolated browser-target builds measured these optional entries, including their shared chunks: request 4,396 bytes (2,123 gzip); cookie 428 (367); websocket 8,160 (3,158); streams 1,374 (813); platform storage 2,879 (1,123); core storage 1,491 (720); IndexedDB 6,222 (2,250). These values are per-entry isolated weights and must not be summed as a combined application size because shared chunks are counted in each dependent entry. They are diagnostic fixture sizes, not release budgets.

Re-run the script on the project's pinned Bun version before comparing results. Production outputs are minified; source maps and metafiles are evidence only and should not be served as application assets unless the deployment deliberately publishes them.
