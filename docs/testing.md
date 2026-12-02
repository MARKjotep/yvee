# Testing and coverage

Yvee uses several kinds of evidence. Unit tests exercise deterministic state,
rendering, routing, storage and request behavior; Playwright exercises browser
integration in the configured Chromium, Firefox and WebKit targets; TypeScript
consumer fixtures check public contracts. These suites answer different
questions and should be read together.

## Subsystem coverage report

Run `bun run scripts/report-subsystem-coverage.ts` to execute the full unit suite
once with Bun's built-in coverage and print LCOV line and function counts for
source modules grouped into DOM and rendering, Yvee routing, Yvee app/runtime/SSR,
network, storage/platform, core state and ownership, utility element API, and
package/platform entries. These source groups are non-overlapping: routing,
network and storage/platform modules are assigned before the broader core or
Yvee app groups. The command prints the Bun version and reproducible coverage
command. Its LCOV artifact is
created in a temporary directory and removed after reporting. Empty groups show
zero counts and `n/a`; malformed rows are ignored and reported. Test failures
still produce a report when Bun generated LCOV, and the command exits with the
test process's nonzero status.

The report intentionally has no combined percentage, threshold, or pass/fail
coverage gate. LCOV line and function counts do not measure branch coverage,
browser integration, accessibility, or behavioral correctness. They also do
not say whether assertions would catch a regression. A high line percentage is
not a substitute for checking important invariants and failure paths.

## Critical invariants and regression evidence

Use the following invariant map alongside the subsystem counts. It names
existing regression suites that exercise key contracts; the lists are a
prioritized index, not a claim that all relevant branches or states are
covered.

| Subsystem | Critical invariant | Known regression evidence | Follow-up / uncovered area |
| --- | --- | --- | --- |
| Core state and ownership | Dependency propagation, scheduler reentrancy, disposal and reference ownership preserve graph and cleanup boundaries. | [Graph invariants](../test/core/graph-invariants.test.ts), [seeded graph evaluation](../test/core/graph-reference.test.ts), [async scheduler](../test/core/state-async.test.ts), [scope owner boundaries](../test/core/scope-owner-boundaries.test.ts) | Expand branch-focused cases when a reproduced defect identifies an untested graph or cleanup transition. LCOV line hits do not establish graph-state or schedule-order completeness. |
| DOM and rendering | Keyed reconciliation preserves the intended node identity; staged commits clean up on failure; serialization escapes untrusted output and keeps SVG/URL semantics correct. | [Keyed render](../test/dom/keyed-render.test.tsx), [seeded reconciliation](../test/dom/reconciliation-seeds.test.tsx), [partial-stage cleanup](../test/dom/partial-stage-cleanup.test.tsx), [rendering trust](../test/dom/rendering-trust.test.tsx), [SSR SVG URLs](../test/dom/ssr-svg-urls.test.tsx) | Continue adding minimized regression cases for reproduced renderer defects; browser-native parsing and interaction evidence is separate from this unit LCOV report. |
| Yvee routing | Route grammar and URL normalization are stable; stale or failed navigation preserves route ownership and recovery behavior. | [Route grammar](../test/yvee/route-grammar-contract.test.ts), [seeded route cases](../test/yvee/route-seeds.test.ts), [navigation races](../test/yvee/navigation-race.test.tsx) | Browser routing and history behavior has separate evidence; configured engines do not establish mobile or embedded WebView behavior. |
| Yvee app, runtime, and SSR | Request contexts and app ownership do not leak state across renders; malformed bootstrap data fails safely. | [SSR isolation](../test/yvee/ssr-isolation.test.tsx), [adversarial SSR context](../test/yvee/ssr-context-adversarial.test.tsx), [SSR bootstrap](../test/yvee/ssr-data.test.ts) | Unit LCOV does not show browser hydration, cross-engine behavior, or app-level recovery UI completeness. |
| Network | Rejected requests and transport failures return documented outcomes and release owned work. | [Request failures](../test/yvee/request-form.test.ts), [network contracts](../test/network/) | Broader live-network conditions and environment-specific transport behavior remain separate from deterministic unit coverage. |
| Storage and platform | Blocked storage and malformed persisted input fail safely without corrupting unrelated app state. | [Storage validation](../test/yvee/storage-validate.test.ts), [storage tests](../test/storage/) | Platform-specific private-mode, third-party storage, offline and quota behavior still needs real target coverage; simulated failures are not equivalent to every browser environment. |
| Cross-subsystem failure paths | Malformed bootstrap data, renderer exceptions, failed guards, aborted navigation and unavailable chunks leave owners recoverable or fail safely. | [SSR bootstrap](../test/yvee/ssr-data.test.ts), [renderer cleanup](../test/dom/partial-stage-cleanup.test.tsx), [guard failures](../test/yvee/yvee-region-guards.test.ts), [navigation races](../test/yvee/navigation-race.test.tsx), [lazy chunk failure](../browser/chunk-recovery.spec.ts) | The lazy-chunk test checks that import failure can be caught by its caller; a complete app-level recovery UI is not established. Browser failure injection is not counted in unit LCOV. |
| Browser interaction and accessibility | Native controls, focus, accessible names and cross-engine interaction retain expected behavior. | [Native controls](../browser/native-controls.spec.ts), [semantic interactions](../browser/semantic-interaction.spec.ts), [accessibility checks](../browser/accessibility.spec.ts) | Manual assistive-technology and physical mobile validation remain separate follow-ups; automated browser checks do not certify screen-reader or mobile behavior. |

When a defect is reproduced, add a focused regression test for the invariant
and failure path before treating coverage counts as evidence that the behavior
is protected.

## Other test commands

- `bun test` runs the unit suite without coverage instrumentation.
- `bun run test:browser` runs the configured Playwright matrix.
- `bun run test:types` checks public consumer TypeScript fixtures.
- `bun run test:docs` compiles documentation examples.

## Troubleshooting local checks

### Documentation example gate fails

Run `bun run test:docs` from the repository root. The gate first checks that
each supported TypeScript/TSX fence in `README.md` and `docs/**/*.md` has a
matching fixture in `type-tests/docs-examples/`, then compiles those fixtures
with `tsconfig.docs-examples.json`. A message about a missing mapping, changed
fence, source-body marker, or unaccounted fixture points to a documentation /
fixture synchronization problem; update the mapped fixture to match the
documented example. A TypeScript diagnostic points to code or types that do not
compile under this gate. Re-run the same command after correcting the reported
source or fixture. Other language fences are listed as excluded; this command
does not compile them. See the [example checker](../scripts/check-doc-examples.ts).

### Browser fixture port is already in use

The Playwright config starts two local servers on `127.0.0.1:3851` and
`127.0.0.1:3852`. If startup reports that a port is occupied, stop the other
local process or choose unused ports for both servers:

```sh
YVEE_FIXTURE_PORT=49511 YVEE_BUN_PORT=49512 bun run test:browser --project=chromium
```

The variables are read by `playwright.config.ts` and passed to the fixture and
demo servers. Keep both values consistent for a run and choose ports that are
available on the machine. This diagnoses the local browser fixture only; it
does not indicate a hosted CI port or service failure. See the
[browser fixture notes](../browser/README.md).
