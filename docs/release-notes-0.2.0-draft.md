# Yvee 0.2.0 release notes — draft, not published

**Status:** Candidate documentation only. `yvee@0.2.0` has not been approved
for publication. Yvee remains pre-1.0; the owner-approved API stability policy
for the documented Yvee exports starts with this release.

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
- Experimental additions include component `ErrorBoundary`, typed route
  builders, bounded region preloading, opt-in exponential backoff for eligible
  bodyless safe requests, and redacted JSON/form request diagnostics. These
  APIs are outside the stable inventory, are labeled
  experimental in the [API reference](api-reference.md), and may change before
  1.0.0. Defaults remain unchanged.

## Migration notes

The earlier published-tarball rehearsal compared a pre-extraction build with the exact
`yvee@0.1.7` npm artifact (SHA-256
`81d568027c6186933ae1f6b5de32f1445b9de631417f8316bdd232a02d091a64`). It found
12 added root runtime exports and no removals; representative state, rendered
HTML and route probes matched. The current package also adds `yvee/browser` and
`yvee/server` subpaths. This bounded runtime fixture does not cover every API,
consumer bundler or TypeScript declaration migration. Review the current
[migration guide](build-and-migration.md) and run application-specific tests
before upgrading. The browser query and element wrapper now come from the
separate [`@yvee/qt` package](build-and-migration.md#browser-query-package).
Update those imports when migrating from 0.1.7.

`QState` and `eventStream` remain available with deprecation guidance. Under
the owner-approved v0.2.0 policy, documented exports remain compatible through
future 0.x releases; intentional breaking changes and removals are reserved for
`1.0.0` or a later major release.

## Verification boundary

The earlier local pre-extraction `0.2.0` worktree passed 501 unit tests (25,272
assertions), strict source and consumer types, documentation examples (84
TypeScript/TSX fences across 85 modules), the isolated asset graph, packed
npm/Bun consumer checks and reproducible package-build checks. The full browser
suite passed 439 tests with 20 explicitly reported skips across configured
Chromium, Firefox and WebKit projects. The production browser smoke passed 6/6;
the focused asset, dynamic-chunk recovery and rolling-deployment fixtures
passed 12/12 across those engines. These are local pre-candidate results: they
do not establish clean exact-SHA hosted CI or provenance for the current
changes, registry publication or application migration. Repeat the checks
against the clean final candidate commit. See the
[0.2.0 release process](release-process-0.2.0.md).
