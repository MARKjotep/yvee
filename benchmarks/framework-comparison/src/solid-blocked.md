# Solid 2 production comparison

The benchmark uses Solid's official browser renderer and compiler path: `solid-js` plus `@solidjs/web`, compiled by `@solidjs/vite-plugin` through Vite. The comparison build emits separate keyed and unkeyed entries.

- Keyed rows use Solid `<For>` with a stable row ID selector and the runner asserts retained node identity across a swap.
- Unkeyed rows use `<For keyed={false}>`, which tracks row accessors by current list position. The runner does not assert stable-ID row identity for this case.

The shared harness verifies the same seven list operations and DOM output as the other fixtures. Browser correctness and timing require running `measure.ts` for the selected Playwright engine; the production bundle alone is not measurement evidence.
