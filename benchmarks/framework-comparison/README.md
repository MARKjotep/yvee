# Production framework comparison fixtures

> Archived and out of scope for Yvee 0.2.0 by owner direction. Root `package.json` no longer installs comparator frameworks or their build plugins; this historical harness is not part of standard install, CI, release acceptance, or roadmap performance gates. Yvee-only measurements remain under the root browser and production benchmark suites. Raw historical results are retained for traceability.

For counter, form, guarded-route and SSR authoring examples across Yvee and five frameworks, see the [cross-framework authoring comparison](AUTHORING.md). Those isolated examples are verified separately and are not the production list benchmark described below.

This directory contains a small task-list fixture intended for diagnostic comparison. It is not a general framework ranking. Run the commands from the repository root:

```sh
bun run benchmarks/framework-comparison/build.ts
FRAMEWORK_COMPARISON_PORT=0 bun run benchmarks/framework-comparison/measure.ts
FRAMEWORK_COMPARISON_BROWSER=firefox FRAMEWORK_COMPARISON_PORT=0 bun run benchmarks/framework-comparison/measure.ts
FRAMEWORK_COMPARISON_BROWSER=webkit FRAMEWORK_COMPARISON_PORT=0 bun run benchmarks/framework-comparison/measure.ts
```

`FRAMEWORK_COMPARISON_BROWSER` accepts `chromium`, `firefox` or `webkit` and defaults to `chromium` for backwards compatibility. Install the corresponding Playwright browser in the local environment before selecting it. The raw filename includes the selected engine (for example, `raw-firefox-<timestamp>.json`), and the schema and environment metadata record the engine and its actual version.

The build uses the installed Bun 1.4.5 bundler for browser-targeted, minified, bundled output with production `NODE_ENV`, source maps and code splitting disabled. Svelte 5 components are compiled through the compiler package already installed with Svelte. Solid 2 components use the official `@solidjs/vite-plugin` JSX compiler and Vite production library build, with `@solidjs/web` as renderer. The build manifest records installed framework/compiler/bundler versions and byte sizes for every generated bundle.

The browser runner serves `/fixture/<bundle>` as an HTML page and loads the selected artifact from `/assets/<bundle>`. It awaits mounting before setting the readiness marker. The runner launches the selected browser headlessly and records raw observations in an engine-named, timestamped `raw-<engine>-*.json` file. Each fixture warms every operation twice using 500 rows, then measures seven 1,000-row samples of create, one-row text update, selection, reorder, append, remove and clear. It records synchronous `setRows` API duration and total elapsed time from before `setRows` through the next animation frame. The total includes the API call, framework work and browser scheduling/rendering through a frame; it is coarse/noisy and does not isolate rendering. The harness verifies keyed node identity on reorder for Preact, React, Vue, Svelte and Yvee. It also asserts the removed appended row is absent and the remaining boundary rows stay in order.

The variants are not identical at the implementation level: vanilla uses `replaceChildren` for each update; framework comparators replace their list state and let the framework render; keyed variants use stable row IDs while native unkeyed variants omit stable keys. Solid's `solid-keyed` uses `<For>` with a stable row-ID selector; `solid-unkeyed` uses `<For keyed={false}>`, which updates item accessors by list position and has no stable-ID identity assertion. Yvee's `yvee-unkeyed` case updates an ordinary `State`-bound JSX child array. Its renderer serializes the current array and replaces the child content when it changes, so the case does not retain or assert stable-ID row identity. The separate `yvee-synthetic-positional` case uses the actual keyed renderer with keys derived from current positions and row state reused at those positions. This synthetic case models positional reuse and must not be read as native Yvee unkeyed reconciliation. The fixture has no server rendering, CSS, hydration, routing, or production application code. Bundle bytes include bundled framework/runtime code and are not transfer-compressed. Do not rank from these results without a broader, controlled study.

## Matrix status

| Comparator | Production bundle | Browser correctness/timing harness | Notes |
| --- | --- | --- | --- |
| Vanilla DOM | Yes | Measured per selected browser; see raw metadata | Direct DOM replacement baseline |
| Preact | Yes | Measured per selected browser; see raw metadata | Keyed and unkeyed |
| React + React DOM | Yes | Measured per selected browser; see raw metadata | Keyed and unkeyed; `flushSync` for synchronous update submission |
| Vue | Yes | Measured per selected browser; see raw metadata | Keyed and unkeyed |
| Svelte | Yes | Measured per selected browser; see raw metadata | Separate keyed and unkeyed compiled components |
| Solid 2 | Yes | Measured in all three selected browsers; see raw metadata | Official `@solidjs/web` renderer and `@solidjs/vite-plugin` JSX build; keyed by row ID and `For keyed={false}` positional unkeyed |
| Yvee | Yes | Keyed and native unkeyed measured in all three selected browsers; see raw metadata | Keyed uses stable-ID `keyed()` rows; unkeyed re-renders a `State`-bound JSX child array and does not retain keyed row identity |
| Yvee synthetic positional | Yes | Separate case measured per selected browser; see raw metadata | Actual keyed renderer with current-position keys and positional state reuse; synthetic comparator only, not an unkeyed Yvee API |

Latest complete comparison results: [Chromium 159.0.8154.6](raw-chromium-2026-12-02T08-59-08.468Z.json), [Firefox 159.0](raw-firefox-2026-12-02T08-59-37.850Z.json), and [WebKit 27.2](raw-webkit-2026-12-02T09-00-37.556Z.json), all on Bun 1.4.5/macOS 27.3 arm64/Apple M1 Pro. Each run includes 14 fixtures, seven workloads, two warm-ups and seven measured samples per workload. Free memory at start varied from about 207 MiB to 667 MiB, so treat these local values as diagnostics, not release evidence or a ranking. Yvee's positional fixture is explicitly synthetic; Solid's unkeyed fixture explicitly uses position-based `<For keyed={false}>`. A restricted sandbox can prevent loopback binding, in which case the runner exits before browser launch and writes no timing JSON. The build manifest remains available at `build/manifest.json`.
