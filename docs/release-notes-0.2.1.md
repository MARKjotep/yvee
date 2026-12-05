# Yvee 0.2.1 release notes

Yvee 0.2.1 is a backward-compatible patch release in the 0.2.x line. The
documented API stability policy from 0.2.0 is unchanged. See the
[0.2.0 release notes](release-notes-0.2.0.md) and the
[0.2.0 release record](release-process-0.2.0.md#020-release-record) for the
earlier release.

## Highlights

- Declarative managed SEO metadata through the experimental `<Seo>` component.
  Route metadata combines with app defaults and supports page text, canonical
  URLs, social cards, robots directives, image metadata, theme colors and
  language alternates.
- `renderSitemap()` from `yvee/server` renders deterministic XML for an
  explicit allowlist of concrete paths and checks each path against registered
  page routes.
- `app.head({ lang })` sets the default document language. `Page.lang` can
  override it per page in server rendering and browser navigation.
- Committed page-view analytics events contain both the route pattern and
  concrete pathname, with a structured previous-route value.
- Pages with `rememberRegion` enabled remember each `regionTree` level's last
  composite view. An in-app link to the bare level id (for example
  `?tab=analytics`) reopens the level's last view (for example
  `?tab=analytics%2Fretention`) instead of resetting to the declared default.
  Explicit composite ids still win, pages without level metadata keep the
  existing flat record, and fresh document loads or history traversal continue
  to render the URL as written, so SSR keeps the level default. Existing stored
  records without the new optional per-level field remain readable.

## Compatibility

- The documented API stability policy established in 0.2.0 remains in effect.
  The new sitemap API and `Page.lang` are additive; `<Seo>` and site analytics
  are experimental.
- The experimental site analytics event now exposes `routePattern` and
  `pathname`; `previousRoute` is a structured `{ routePattern, pathname }`
  value. The old `route` and string `previousRoute` shapes are not emitted.
- The region storage key (`yvee:region:<path>`) and flat `id`/`regionIds`
  record shape are unchanged. The new `levelViews` field is optional and
  backward-compatible.
- No runtime or development dependency changed. `dist/` was rebuilt with the
  repository builder and includes the runtime and declaration updates.

## Migration notes

No migration is required for existing stable API use. Applications that enable
`rememberRegion` on a page built by `regionTree()` receive the per-level
behavior automatically. Applications adopting the experimental analytics
event should read `routePattern` and `pathname`; route values no longer have
legacy aliases. A fresh document load of a bare region level still renders the
declared default in SSR, as documented in the
[routing guide](routing.md#regions-and-region-state).

## Verification boundary

The prepared replacement artifact passes unit, source/consumer/example types,
documentation examples, isolated asset build, package build, packed npm/Bun
consumers and reproducible packing. Focused browser checks pass in Chromium.
The owner reports publication; registry visibility and artifact integrity are
pending verification. The full multi-engine and production browser suites were
not rerun. See the
[0.2.1 release record](release-process-0.2.1.md#yvee-021-release-record).
