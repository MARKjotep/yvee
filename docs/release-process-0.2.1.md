# Yvee 0.2.1 release record

**Status: 🟡 published (owner-reported) · registry propagation and verification pending.**

On 2026-12-05, the package owner reported publishing `yvee@0.2.1`. Registry
visibility may lag, so this record follows the owner's report and does not claim
a current `npm view`, install, or integrity check. The earlier 404/401 response
below describes the first, superseded publication attempt only.

The published version is `0.2.1`; the owner directed retaining it because the
first attempt did not publish or consume that version. The prepared replacement
contains the integrated SEO, analytics, sitemap, document-language and
region-memory work. The registry artifact has not yet been compared with the
prepared local tarball.

The manual release procedure in
[release-process-0.2.0.md](release-process-0.2.0.md) remains the active
process. This document records the owner-reported publication, the prepared
local artifact, and the original rejected attempt as history.

## Published release status

| Field | Value |
| --- | --- |
| Package | `yvee@0.2.1` |
| Publication status | Published per owner report, 2026-12-05 |
| Registry visibility | Pending propagation; not checked after the report |
| Registry integrity / clean install | Not yet verified |
| Prepared artifact | SHA-256 `085f245bf9be329e9a331ff72e2b27fed362c7a2b79e5c23df770582e9cfc660` |

## Prepared package artifact

| Field | Value |
| --- | --- |
| Package version | `0.2.1` (retained; not bumped) |
| Source commit | `fae292dcbc67135f4f0237380d7a893290e96765` |
| Package tarball | `.ai/reports/artifacts/0.2.1/final-fae292d/yvee-0.2.1.tgz` (95,333 bytes, 17 files) |
| Tarball SHA-256 | `085f245bf9be329e9a331ff72e2b27fed362c7a2b79e5c23df770582e9cfc660` |
| Tarball SHA-1 (npm shasum) | `c944b13ee87e58d2bf565b90bbc70404838815ed` |
| Tarball integrity | `sha512-g3aGLXR54co9C2Vy7ejlPl7jrloxGa0j8R019IjwXzQqHVti+NyT4aLlERTQKyDa/1mKnYhe4OBq5qs8/Il3Rw==` |
| `bun.lock` SHA-256 | `307843ac2b596ad118c3fdd63c82b72c160f4f3b4c24f065964f0644f3cc158e` |
| Toolchain | Bun 1.4.5; npm 11.21.3; TypeScript 5.9.3 |

The tarball contains `LICENSE`, `README.md`, `package.json`, and `dist/` only.
The independent reproducible-pack check produced two byte-identical tarballs
with the recorded SHA-256. The old candidate artifact below is superseded; do
not publish it.

### Replacement local checks

| Gate | Result |
| --- | --- |
| `bun install --frozen-lockfile` | pass; no changes |
| `bun test` | pass; 724 passed, 64 skipped, 0 failed; 36,650 assertions |
| Source, consumer and example type checks | pass |
| `bun run scripts/check-asset-build.ts` | pass |
| `bun run scripts/report-production-app-size.ts` | informational; gzip bootstrap delta +16,125 bytes; no cap enforced |
| `bun run test:docs` | pass; 89 TypeScript/TSX fences across 90 modules |
| `bun run build` | pass |
| `bun run scripts/check-packed-consumer.ts` | pass; 17 package files; npm and Bun consumers |
| `bun run scripts/check-reproducible-pack.ts` | pass; both SHA-256 values `085f245bf9be329e9a331ff72e2b27fed362c7a2b79e5c23df770582e9cfc660` |
| `npm pack --ignore-scripts` | pass; wrote the candidate artifact above |
| Focused browser checks | SEO/analytics matrix 39/39 and SEO reference 3/3; final document-language Chromium specs 3/3 |
| `git diff --check` | pass after release-note and workflow edits |

The default sandbox browser run cannot bind fixture port 3851 (`EADDRINUSE`);
the final Chromium checks passed with approved loopback access. The full
multi-engine suite and production browser smoke were not rerun for the prepared
artifact. Hosted candidate attestation was not run. The owner reports that the
package was published; no post-publication registry or integrity check has
been performed.

## Original candidate (superseded)

The initial artifact was built from `639c4a8910381d222316d667ea2af44a487bfe76`
and contained only the per-level region-memory change. Its failed publication
attempt is retained as historical evidence below. Its registry checks found no
published `0.2.1` at that time; the later owner report above supersedes that
publication status.

### Original version decision

0.2.1 is a patch increment consistent with the repository's own precedent:
the 0.1.5 and 0.1.7 feature releases were patch bumps. The change adds no
public export and only refines the opt-in `rememberRegion` behavior for pages
built by `regionTree()`; the smallest bump consistent with precedent was
chosen. It remains backward-compatible under the 0.2.0 stability policy.

### Original candidate artifact

| Field | Value |
| --- | --- |
| Package version | `0.2.1` |
| Source commit | `639c4a8910381d222316d667ea2af44a487bfe76` |
| Commit subject | `release: yvee 0.2.1 — per-level region memory` |
| Worktree at gate | clean |
| Package tarball | `yvee-0.2.1.tgz` (91,397 bytes, 17 files) |
| Tarball SHA-256 | `c7806f94cc1c70c821c6f12f8eefb1505360d1efa790bf9f5d9814f38bfc108d` |
| Tarball SHA-1 (npm shasum) | `be3d0f7a987c3ef48b9a7ff707906784bf797571` |
| Tarball integrity | `sha512-D8UgFOx6g05LPT70w0obduNlhFzhCXcux/WFKpszm0ibHcMRkJVh5ka8R4zldz2Mz2fx6rqw+SdHvC0ON7PLUg==` |
| `bun.lock` SHA-256 | `307843ac2b596ad118c3fdd63c82b72c160f4f3b4c24f065964f0644f3cc158e` |
| Toolchain | Bun 1.4.5; Node v24.22.3; npm 11.19.1; TypeScript 5.9.3 |
| Browsers | Chromium 159.0.8154.6; Firefox 159.0; WebKit 27.2; Playwright 1.65.2 |

The local `npm pack --ignore-scripts` tarball digest matched the digest produced
independently by `scripts/check-reproducible-pack.ts`. The package contains the
17 declared files: `LICENSE`, `README.md`, `package.json` and `dist/` (including
`dist/chunks/`). No source maps, runtime dependencies or private files are
included.

### Original local release gate

Run at `639c4a8` on macOS (darwin, arm64), 2026-12-05. Logs are in the
ignored `.ai/reports/logs/0.2.1/` directory.

| Gate | Command | Exit | Result |
| --- | --- | --- | --- |
| Frozen install | `bun install --frozen-lockfile` | 0 | pass |
| Unit | `bun test` | 0 | 704 pass, 64 opt-in skip, 0 fail; 768 tests, 36,524 assertions |
| Source types | `bun run tsc --noEmit -p tsconfig.source.json` | 0 | pass |
| Consumer types | `bun run test:types` | 0 | pass |
| Example types | `bun run typecheck:examples` | 0 | pass |
| Asset graph | `bun run scripts/check-asset-build.ts` | 0 | pass |
| Production size report | `bun run scripts/report-production-app-size.ts` | 0 | informational; no byte cap |
| Build | `bun run build` | 0 | pass; deterministic against committed `dist/` |
| Docs examples | `bun run test:docs` | 0 | 86 TypeScript/TSX fences across 87 modules |
| Packed consumers | `bun run scripts/check-packed-consumer.ts` | 0 | npm and Bun consumers; 17 files |
| Reproducible pack | `bun run scripts/check-reproducible-pack.ts` | 0 | two independent tarballs byte-identical |
| Browser suite | `YVEE_PERFORMANCE_SMOKE=1 bun run test:browser --workers=1` | 1 | 478 pass, 20 skip, 21 known failures |
| Production browser | `bunx playwright test --config=playwright.production.config.ts --workers=1` | 0 | 13 pass, 2 skip, 0 fail |

### Pre-existing browser failures

The 21 failures are the recorded `HEAD` baseline and are unrelated to this
change. They were independently reproduced from a pristine `git archive` of
`077809e` (the pre-release `HEAD`) by running the same seven cases: 21 failed,
with identical file, line and title across Chromium, Firefox and WebKit.

- `browser/app-owned-lifecycle.spec.ts:57` — 3
- `browser/keyed.spec.ts:424`, `:501`, `:651` — 9
- `browser/non-root-static-hosting.spec.ts:3` — 3
- `browser/sample.spec.ts:3` — 3
- `browser/seo-reference.integration.spec.ts:34` — 3

All other browser cases passed, including the new
`browser/remembered-region-level.spec.ts` (9/9 across three engines) and the
updated dashboard keep-state regression.

### Original publication attempt

On 2026-12-05, `npm publish` ran from the clean candidate worktree. Its
`prepublishOnly` hook re-ran `bun test` (704 pass, 64 skip, 0 fail) and
`bun run build` successfully, then the registry rejected the upload:

```text
npm notice Publishing to https://registry.npmjs.org/ with tag latest and default access
npm error code E404
npm error 404 Not Found - PUT https://registry.npmjs.org/yvee - Not found
npm error 404
npm error 404  The requested resource 'yvee@0.2.1' could not be found or you do not have permission to access it.
npm error 404
```

Follow-up checks:

- `npm whoami` → `E401 Unauthorized` (the configured `//registry.npmjs.org/:_authToken` is not accepted).
- `npm view yvee@0.2.1 version` → `E404` (not published).
- `npm view yvee maintainers` → `markjotep <markjotep@gmail.com>` (the package exists; this is an ownership/credential problem, not a missing package).
- No `NPM_TOKEN` or `NODE_AUTH_TOKEN` environment variable is set, and the repository has no `.npmrc`.

At the time of this original attempt, no package version was consumed by the
registry. The owner's later publication report is recorded at the top of this
document.

### Original post-attempt verification

These checks were performed before the owner's later publication report and
are historical rather than current registry evidence.

| Check | Result |
| --- | --- |
| `npm view yvee version` | `0.2.0` (0.2.1 absent) |
| Registry clean-room install | blocked; `yvee@0.2.1` does not exist in the registry |
| Local-tarball clean-room install (`npm install yvee-0.2.1.tgz`) | pass |
| Entry-point smoke | root 103 exports; `yvee/browser` and `yvee/server` load |
| Feature probe on packed artifact | pass; `levelViews` present and the recorder stores `{ analytics: "analytics/retention" }` |

### Post-publication verification still pending

After registry propagation, verify `npm view yvee@0.2.1 version`, download the
registry tarball and compare its integrity with the prepared artifact if that
is the artifact that was published, then perform a clean install. Update this
record with observed registry output and artifact integrity before marking the
release technically verified.
