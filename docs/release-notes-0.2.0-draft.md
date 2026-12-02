# Yvee 0.2.0 release notes — draft, not published

**Status:** Candidate documentation only. `yvee@0.2.0` has not been approved
for publication. Yvee remains pre-1.0, and these notes make no 1.0 API
compatibility promise.

## Highlights since the 0.1.7 source snapshot

- The build uses published `@xyrah/oven` as a development-only tool; no runtime
  dependency was added.
- State updates can set a positive-integer `feedbackLimit`. Exceeding it
  reports `StateFeedbackError` and suppresses further notifications until the
  update drain is quiescent. The default remains unlimited.
- Server bootstrap data is owned by its app and consumed only by the matching
  app. CSRF token caching is scoped to the browser fetch transport.
- DOM cleanup preserves other roots' global listeners and only clears an
  element reference still owned by the releasing scope. Nested apps can own
  head base elements and restore previous values on disposal.
- Static Unicode routes match literal and URL-encoded forms.
- The package includes current root/browser/server/JSX entries and their
  declarations; the isolated packed gate checks all five export-map keys.

## Migration notes

The local source-snapshot rehearsal compared repository commit
`0cbd796a1440a3501f5cc15b2b5b30551046c2c5` (manifest version `0.1.7`) with the
current candidate. It found 12 added root runtime exports and no removals in
those source snapshots; representative state, rendered HTML and route probes
matched. This is not evidence that the Git snapshot is byte-identical to the
published npm `0.1.7` tarball: the registry fetch failed DNS. Review the current
[migration guide](build-and-migration.md) and run application-specific tests
before upgrading.

`QState` and `eventStream` remain available with deprecation guidance. This
pre-1.0 release does not promise that these APIs or other documented APIs will
remain compatible in future 0.x releases.

## Verification boundary

The dirty local `0.2.0` worktree passed unit tests (470), strict source and
consumer types, documentation examples (78 TypeScript/TSX fences across 79
modules), the isolated asset graph, and packed npm/Bun consumer checks. The
browser suite passed 433 tests with 20 explicit skips across Chromium
159.0.8154.6, Firefox 159.0 and WebKit 27.2. These are pre-candidate results:
they do not establish clean exact-SHA hosted CI, release provenance, registry
publication or application migration. Repeat the checks against the clean
candidate commit. See the [0.2.0 release process](release-process-0.2.0.md).
