# Changelog

All notable changes to `yvee` are recorded here.

See the [0.3.1 release notes](docs/release-notes-0.3.1.md), the
[0.3.0 release notes](docs/release-notes-0.3.0.md), the
[0.2.8 release notes](docs/release-notes-0.2.8.md), the
[0.2.7 release notes](docs/release-notes-0.2.7.md), the
[0.2.6 release notes](docs/release-notes-0.2.6.md), the
[0.2.5 release notes](docs/release-notes-0.2.5.md), the
[0.2.4 release notes](docs/release-notes-0.2.4.md), the
[0.2.3 release notes](docs/release-notes-0.2.3.md), the
[0.2.2 release notes](docs/release-notes-0.2.2.md), and the
[0.2.1 release notes](docs/release-notes-0.2.1.md). The
[0.2.0 release notes](docs/release-notes-0.2.0.md) and
[release record](docs/release-process-0.2.0.md#020-release-record) remain
available.

## 0.3.1 — prepared 2026-12-21

- Mirrored builds now identify linked or hoisted dependencies that resolve outside the allowed directories and suggest a local install. The import rules and output publication behavior are unchanged.

## 0.3.0 — released 2026-12-16

- Client-side Router and Region transitions keep the previous styled view by default if a required linked stylesheet fails or does not load within eight seconds. Set `app.head({ stylesheetFailure: "continue" })` to preserve the 0.2.x fallback.
- When a failed Back or Forward traversal retains the previous view, return to its browser history entry when it can be identified, without replacing the attempted destination. A native retry can reach the preserved destination after the stylesheet recovers.
- Initial document loads are unchanged. Optional stylesheets do not block navigation in retain mode. Handle `YVEE_STYLESHEET_UNAVAILABLE` in `app.onError` to offer a visible retry.

## 0.2.8 — released 2026-12-16

- Apply scroll with the incoming route body and styles. Back and Forward restore saved positions, and a failed transition restores the previous view’s scroll.
- Allow Router and Region transitions to retain the previous styled view when a required linked stylesheet fails or times out. Enable with `app.head({ stylesheetFailure: "retain" })`; the existing fallback remains the default.
- Add three-browser regression coverage for route scroll, late content, stylesheet retry, and superseded transitions.

## 0.2.7 — released 2026-12-12

- Reduce the JavaScript retained by state-only imports. Full route builds get a smaller improvement from shared navigation and head-rendering code.
- Recognize the installed CLI’s own locally linked Yvee runtime in mirrored builds.
- Support optional real-directory output in mirrored builds with explicit exact-name and suffix retention rules. The default remains a managed symlink.
- Document the new configuration in the editor schema and CLI help. Reject cleanup paths that alias or overlap sources, including common case-insensitive filesystem cases; failed builds leave the previous client intact.

## 0.2.6 — prepared 2026-12-11

- Add opt-in mirrored CLI output for existing HTTP hosts. The browser and SSR host use the same compiled entry, and CSS and lazy chunks keep source-relative paths.
- Check the compiled renderer before atomically activating a new client tree. A failed build keeps the last working output.
- Keep the existing split build and its CLI options as the default.
- Ship a JSON Schema for config autocomplete and validation, linked from new starters.

## 0.2.5 — prepared 2026-12-11

- Package the Bun CLI for building, starting, scaffolding, and rebuilding SSR applications.
- Default to standalone CSS file URLs; offer Bun CSS bundling and per-target externals as app configuration.
- Add optional static HTML export for an explicit list of public routes.
- Move the library and repository examples to direct Bun builds while retaining the existing package entrypoints.
- Fix keyed-list initialization after asynchronous source changes and clean up detached keyed owners safely.
- Add a loopback tasks pilot with local SQLite backup and restore. No pilot deployment is included.

## 0.2.4 — prepared 2026-12-08

- Preserve tree-shaking hints in the published JavaScript so consumer bundlers can drop unused browser storage.
- Extend the packed bundle checks to verify unused storage is dropped, used storage is retained, and the browser entry excludes server rendering and WebSocket support.

## 0.2.3 — prepared 2026-12-07

- Add experimental `yvee/worker` for typed dedicated worker calls, cancellation, transfers and scoped disposal.
- Add experimental `yvee/service-worker` for explicit registration and a public offline fallback with scoped precaching.
- Document worker deployment, SSR behavior and offline stylesheet credentials.

## 0.2.2 — prepared 2026-12-06

Work after the published `yvee@0.2.1`, addressing issues reported against that
version.

### Added

- `Page.pageWillLeave(context)` lets the active page allow, stop, or redirect an
  in-app full-route request before the destination's guards and loading run.
  The context contains URL snapshots, route parameters, page data and an
  `AbortSignal`; `PageLeaveContext` is exported from `yvee`, `yvee/browser` and
  `yvee/server`. The hook covers intercepted links, `navigate`, `replace` and
  direct URL-state requests, including bounded redirects and `returnTo`. It does
  not run for Back/Forward, region or fragment changes, initial rendering or
  direct document loads, which keep their existing traversal and guard paths.
- `Seo({ twitterCreator })` emits `twitter:creator` with the same @handle
  validation as `twitterSite`. Route values inherit or override the app default
  independently without duplicating a managed tag.
- Layouts receive a second `LayoutContext` argument with a `resources`
  `DisposalScope`. The server owns one scope per request and disposes it after
  rendering, including failed renders; the browser owns one scope per mount,
  keeps it across soft route and region changes, and disposes it on unmount or a
  failed or superseded mount. Late registrations on a disposed scope release
  immediately. `app.resources` keeps its existing app lifetime.

### Changed

- WebSocket retry budgets now count consecutive reconnects and reset after a
  successful open, so repeated recoveries no longer permanently exhaust the
  policy. Retry policies accept a synchronous
  `shouldRetry(closeEvent, retryNumber)` predicate; returning false or throwing
  ends the load, and a thrown predicate is reported. Other retry options and
  defaults are unchanged.
- Reloading a WebSocket path after a terminal close returns a fresh controller.
  Disposal still deletes only the controller it owns, so a replacement is not
  removed by a stale close callback.
- `Seo` accepts the string form of `themeColor` without an SSR failure. The
  shorthand is serialized consistently for the managed marker, while the
  default/light/dark slot object and named color validation are unchanged.
- Shared head composition keeps one ordinary `rel="canonical"` link: the last
  canonical (the active region view) wins over the region chrome canonical,
  while stylesheet, alternate and unrelated links keep their order.
- The HTML and SVG TSX attribute maps now cover the missing standard attributes,
  including global `inert`, `popover`, `inputmode` and `nonce`, element-specific
  `th` `abbr`, `fetchpriority`, `imagesrcset`, `focusable`, nested SVG
  `viewBox`, and native hyphenated SVG presentation names such as `font-size`
  and `fill-rule`. Existing camel-case SVG aliases remain accepted; attribute
  names are still emitted verbatim, so native spellings are the portable form.
- `EAttr` and its `DOMAttr` alias now accept a `Record<string, unknown>`
  attribute bag, while intrinsic `data-*` and `aria-*` values keep their
  narrower primitive type.
- `buildReturnTo` now rejects malformed inputs with a `TypeError` instead of
  producing a corrupted destination. `readReturnTo` round-trips legitimate
  leading and later encoded slashes, while still rejecting escaped controls,
  backslashes and network-path destinations.
- Browser-storage guidance now shows failures propagating from direct and
  staged writes and removals, and distinguishes optional preference writes from
  persistence the application requires. The runtime behavior is unchanged.
- Added an app-owned example for cross-tab session checks and guidance for
  live WebSocket authorization and rolling-deploy chunk failures.
- Full-route URL state is published at commit: `app.url` and the client URL
  state keep the committed URL while a request is pending, and stay unchanged
  when it is denied, fails or is canceled. Observe the URL state or wait for
  the route to settle instead of reading it immediately after `navigate()`.
- Full-route in-app history entries are written only after the candidate route
  is prepared and accepted. Full-route `navigate()` no longer pushes
  synchronously, and a full-route request queued during the boot window replays
  through the same commit path. A failed or canceled history write leaves the
  outgoing entry, address, body and head unchanged.

### Fixed

- Hydration no longer re-inserts an unchanged managed `<base>` element. A head
  whose base href already matches the first base adopts that node (including
  the server-rendered one), keeping it across route handoffs until the last
  owner releases it. WebKit enforces CSP `base-uri` for dynamic base
  insertions, so unchanged pages no longer log a spurious violation; a
  differing href still reconciles normally.

## 0.2.1 — 2026-12-05

### Added

- Experimental managed SEO metadata through `<Seo>`, including route/app
  precedence, canonical and alternate links, social cards, robots directives,
  image metadata, and theme colors.
- `renderSitemap()` from `yvee/server` for deterministic XML generated from an
  explicit allowlist of concrete paths checked against registered page routes.
- `app.head({ lang })` as the default HTML document language and `Page.lang` as
  a per-page override for SSR and browser navigation.
- Committed page-view analytics events with route pattern and concrete
  pathname, plus a structured previous route.
- Pages with `rememberRegion` enabled now remember each `regionTree` level's
  last composite view. An in-app link to the bare level id (for example
  `?tab=analytics`) reopens the level's last view (for example
  `?tab=analytics%2Fretention`) instead of resetting to the declared default.
  Explicit composite ids still win, pages without level metadata keep the
  existing flat record, and fresh document loads or history traversal continue
  to render the URL as written, so SSR keeps the level default. Existing
  stored records without the new optional per-level field remain readable.

### Changed

- The experimental site analytics event uses `routePattern` and `pathname`;
  the former `route` and string `previousRoute` fields have no compatibility
  aliases.

## 0.2.0

### Compatibility

- Starting with 0.2.0, the documented Yvee exports retained after the companion
  package extraction are stable. Future
  0.x releases must remain backward-compatible; intentional breaking changes
  and stable API removals are reserved for 1.0.0 or a later major release.
  See the [versioning and migration policy](docs/build-and-migration.md#compatibility-and-migration).

### Changed

- The browser query and element wrapper moved to the independently
  published `@yvee/qt` package. [Migration guide](docs/build-and-migration.md#browser-query-package).
- The build toolchain now uses the published `@xyrah/oven` ^0.0.5 dev
  dependency instead of the previous linked local build (0.0.1). Oven remains a
  dev-only dependency; no runtime dependency was added.
- State updates can opt into a positive-integer `feedbackLimit`; exceeding it
  reports the exported `StateFeedbackError` and suppresses notifications until
  the update drain is quiescent. The default remains unlimited.
- Server-rendered bootstrap data now carries an app owner and is consumed only
  by the matching app. Initial hydration is scoped to its app, including when
  multiple roots or delayed error pages overlap. Browser CSRF token caching is
  scoped to its fetch transport; server requests do not share a module cache.
- DOM cleanup is scoped per rendered root: resetting one root preserves other
  roots' global listeners, and a released element ref clears only the element
  it assigned. Head base elements can be owned by nested apps and restored on
  disposal. Static Unicode routes match both literal and URL-encoded paths.
- `dist/` was rebuilt with the published toolchain and includes these runtime
  and declaration changes; it is not byte-identical to 0.1.7.
- Dev dependency `@axe-core/playwright` bumped from ^4.14.0 to ^4.14.1.

### Experimental additions

- Added an experimental `ErrorBoundary` for rejected asynchronous component
  construction and promise-valued component contexts.
- Added experimental `defineRoute()` typed path builders and explicit
  `preloadRegion()` for bounded region-module and stylesheet preloading.
- Added opt-in experimental exponential retry backoff for eligible bodyless
  safe requests, plus redacted diagnostics in JSON and form request helpers.
  Defaults remain unchanged.

These additions are outside the stable Yvee API inventory and are
marked experimental in the API reference. Their contracts may change before
1.0.0.

## 0.1.7 — 2026-11-25

### Added

- Automatic JSX runtime: `.tsx` files need no `dom`/`frag` import. Configure
  `"jsx": "react-jsx"` and `"jsxImportSource": "yvee"`; Bun 1.4+ is recommended
  because its transpiler and `Bun.build` honor the same settings.
- New package exports `yvee/jsx-runtime` (`jsx`, `jsxs`, `Fragment`) and
  `yvee/jsx-dev-runtime` (`jsxDEV`, `Fragment`), with types shipped from
  `dist/index.d.ts`.
- `regionTree` now records level metadata for each `regionLevel`: the view
  rendered by the bare level id and the declared view segments. The flattened
  `Record<string, RegionLoader>` keys are unchanged; read the metadata with the
  new `regionLevelIds(regions)` and `defaultViewFor(regions, regionId)` helpers,
  both exported from the package entry.
- Test coverage for zero-import JSX: a unit-rendering fixture, consumer type
  tests, and a browser fixture/spec that render intrinsics, components,
  fragments and keyed lists without importing `dom`/`frag`.

### Changed

- The classic JSX factories remain fully supported: `"jsx": "react"` with
  `jsxFactory`/`jsxFragmentFactory` and `import { dom, frag } from "yvee"`
  keep working. The component contract is unchanged — `(props, ...children)`,
  children never on `props`, and `key` stays in the attribute object.
- Development builds use the linked `@ohmyqt/oven` 0.0.1 dev dependency, whose
  new `jsx` and `tsconfig` passthrough options select the automatic runtime
  explicitly. Oven is a dev-only dependency; no runtime dependency was added.
