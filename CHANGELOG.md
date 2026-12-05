# Changelog

All notable changes to `yvee` are recorded here.

See the [0.2.1 release notes](docs/release-notes-0.2.1.md). The
[0.2.0 release notes](docs/release-notes-0.2.0.md) and
[release record](docs/release-process-0.2.0.md#020-release-record) remain
available.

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
