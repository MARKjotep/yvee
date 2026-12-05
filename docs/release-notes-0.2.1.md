# Yvee 0.2.1 release notes

Yvee 0.2.1 is a backward-compatible patch release in the 0.2.x line. The
documented API stability policy from 0.2.0 is unchanged. See the
[0.2.0 release notes](release-notes-0.2.0.md) and the
[0.2.0 release record](release-process-0.2.0.md#020-release-record) for the
earlier release.

## Highlight

- Pages with `rememberRegion` enabled now remember each `regionTree` level's
  last composite view. An in-app link to the bare level id (for example
  `?tab=analytics`) reopens the level's last view (for example
  `?tab=analytics%2Fretention`) instead of resetting to the declared default.
  Explicit composite ids still win, pages without level metadata keep the
  existing flat record, and fresh document loads or history traversal continue
  to render the URL as written, so SSR keeps the level default. Existing stored
  records without the new optional per-level field remain readable.

## Compatibility

- No public exports were added, removed or changed; the feature is opt-in
  through the existing page-level `rememberRegion` flag.
- The storage key (`yvee:region:<path>`) and the flat `id`/`regionIds` record
  shape are unchanged. The new `levelViews` field is optional and
  backward-compatible.
- No runtime or development dependency changed.
- `dist/` was rebuilt with the repository builder and includes the runtime and
  declaration updates.

## Migration notes

No application migration is required. Applications that enable
`rememberRegion` on a page built by `regionTree()` receive the per-level
behavior automatically; all other pages keep their previous behavior. A fresh
document load of a bare level id still renders the declared default view in
SSR, as documented in the [routing guide](routing.md#regions-and-region-state).

## Verification boundary

The local release gate covers unit, source/consumer/example types, documentation
examples, isolated asset build, package build, packed npm/Bun consumers,
reproducible packing and the configured Chromium/Firefox/WebKit browser suites.
The exact commands, results and the known pre-existing browser failures are
recorded in the [0.2.1 release record](release-process-0.2.1.md#021-release-record).
