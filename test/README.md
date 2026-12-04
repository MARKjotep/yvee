# Test layout

`bun test` discovers these suites through `bunfig.toml`:

- `core/`: state, derived values, scopes and disposal.
- `dom/`: DOM helpers, rendering and trust boundaries.
- `network/`: validated requests, WebSockets and EventSource.
- `rossa/`: installed Rossa SSR handoff, plus opt-in live Bun demo transport checks.
- `storage/`: local/session storage, migrations and IndexedDB.
- `yvee/`: app runtime, routing, SSR and example regressions.

The in-process Rossa handoff checks run with `bun test test/rossa/ssr-smoke.test.ts`.
The live demo HTTP and WebSocket checks start the actual Bun example and are
opt-in so ordinary `bun test` stays local and deterministic:

```sh
YVEE_ROSSA_LIVE=1 bun test test/rossa/demo.live.test.ts
```

The live fixture accepts `/` or a nested `basePath`, reports the actual
OS-assigned listener origin, and removes its child process, build output, and
Playwright artifacts when closed. Playwright suites can import the same
Node-compatible helper from `test/rossa/live-server.ts`. Bun ignores the
Playwright `*.spec.ts` files under `test/rossa/`. Run them with
`bun run test:browser --config=test/rossa/playwright.config.ts <spec>`.

The runnable Bun app lives in `../examples/yvee-bun/`; its app regression suite
is `yvee/yvee-bun.test.ts`. Standalone browser suites remain in `../browser/`,
and consumer TypeScript contracts remain in `../type-tests/`. Documentation
fence fixtures live in `docs-examples/` and are checked by `bun run test:docs`.

Run a group with `bun test ./test/storage` or `bun test ./test/core`.
