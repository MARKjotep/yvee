# Production framework comparison fixtures

This directory contains a small task-list fixture intended for diagnostic comparison. It is not a general framework ranking. Run the commands from the repository root:

```sh
bun run benchmarks/framework-comparison/build.ts
FRAMEWORK_COMPARISON_PORT=0 bun run benchmarks/framework-comparison/measure.ts
```

The build uses the installed Bun 1.4.5 bundler for browser-targeted, minified, bundled output with production `NODE_ENV`, source maps and code splitting disabled. Svelte 5 components are compiled through the compiler package already installed with Svelte. The build manifest records installed framework versions and byte sizes for every generated bundle.

The browser runner serves `/fixture/<bundle>` as an HTML page and loads the selected artifact from `/assets/<bundle>`. It awaits mounting before setting the readiness marker. The runner launches headless Chromium and records raw observations in a timestamped `raw-*.json` file. Each fixture warms every operation twice using 500 rows, then measures seven 1,000-row samples of create, one-row text update, selection, reorder, append, remove and clear. It records synchronous `setRows` API duration and total elapsed time from before `setRows` through the next animation frame. The total includes the API call, framework work and browser scheduling/rendering through a frame; it is coarse/noisy and does not isolate rendering. The harness verifies keyed node identity on reorder for Preact, React, Vue, Svelte and Yvee. It also asserts the removed appended row is absent and the remaining boundary rows stay in order.

The variants are not identical at the implementation level: vanilla uses `replaceChildren` for each update; framework comparators replace their list state and let the framework render; keyed variants use stable row IDs while unkeyed variants omit keys. The fixture has no server rendering, CSS, hydration, routing, or production application code. Bundle bytes include bundled framework/runtime code and are not transfer-compressed. Do not rank from these results without a broader, controlled study.

## Matrix status

| Comparator | Production bundle | Browser correctness/timing harness | Notes |
| --- | --- | --- | --- |
| Vanilla DOM | Yes | Measured in Chromium 159.0.8154.6 | Direct DOM replacement baseline |
| Preact | Yes | Measured in Chromium 159.0.8154.6 | Keyed and unkeyed |
| React + React DOM | Yes | Measured in Chromium 159.0.8154.6 | Keyed and unkeyed; `flushSync` for synchronous update submission |
| Vue | Yes | Measured in Chromium 159.0.8154.6 | Keyed and unkeyed |
| Svelte | Yes | Measured in Chromium 159.0.8154.6 | Separate keyed and unkeyed compiled components |
| Solid | No | No | See [`src/solid-blocked.md`](src/solid-blocked.md) |
| Yvee | Yes | Keyed variant measured in Chromium 159.0.8154.6 | Uses its actual `keyed()` descriptor and `mountRoot()` renderer; no unkeyed variant |

Latest raw run: [`raw-2026-12-02T07-02-04.651Z.json`](raw-2026-12-02T07-02-04.651Z.json). It used Bun 1.4.5 on macOS 27.3 arm64/Apple M1 Pro with headless Chromium 159.0.8154.6. The runner recorded about 65 MiB free at start, so treat these local values as diagnostics, not release evidence or a ranking. Only Chromium was measured. Solid and Yvee unkeyed coverage remain missing; this directory does not complete the full Y13-02 matrix. A restricted sandbox can still prevent loopback binding, in which case the runner exits before Chromium and writes no timing JSON. The build manifest remains available at `build/manifest.json`.
