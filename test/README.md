# Test layout

`bun test` discovers these suites through `bunfig.toml`:

- `core/`: state, derived values, scopes and disposal.
- `dom/`: DOM helpers, rendering and trust boundaries.
- `network/`: validated requests, WebSockets and EventSource.
- `rossa/`: installed Rossa and Yvee integration checks. Suites are grouped into
  `admin/`, `api/`, `examples/`, `full-stack/`, `harness/`, `rendering/`,
  `routing/`, and `transport/`.
- `storage/`: local/session storage, migrations and IndexedDB.
- `yvee/`: app runtime, routing, SSR and example regressions.

The in-process Rossa handoff checks run with `bun test test/rossa/rendering/ssr-smoke.test.ts`.
The live demo HTTP and WebSocket checks start the actual Bun example and are
opt-in so ordinary `bun test` stays local and deterministic:

```sh
YVEE_ROSSA_LIVE=1 bun test test/rossa/examples/demo.live.test.ts
```

The live fixture accepts `/` or a nested `basePath`, reports the actual
OS-assigned listener origin, and removes its child process, build output, and
Playwright artifacts when closed. Playwright suites can import the same
Node-compatible helper from `test/rossa/harness/live-server.ts`. Bun ignores the
Playwright `*.spec.ts` files under `test/rossa/`. Run them with
`bun run test:browser --config=test/rossa/playwright.config.ts <spec>`.
The analytics spec covers `/` and `/journal` by default; set
`YVEE_BUN_BASE_PATH=/` or `YVEE_BUN_BASE_PATH=/journal` to focus on one mount.

The Rossa suites cover HTTP methods, guards and CSRF, MCP, OpenAPI, plugins,
SQLite, event streams, TLS WebSockets, and Yvee hydration with browser navigation. To run
the matrix, use the installed browser engines and an `openssl` executable for
the temporary loopback certificate:

```sh
YVEE_ROSSA_LIVE=1 YVEE_ROSSA_SOCKET_LIVE=1 bun test test/rossa
bun run test:browser --config=test/rossa/playwright.config.ts full-stack.spec.ts admin-dashboard.spec.ts
```

Run `bun run test/rossa/admin/admin-dashboard.live.server.ts` to open the local
test dashboard. Browse to the printed login URL, request a PIN for
`markjotep@gmail.com`, and sign in with the mock PIN `098765`. The fixture sends
no email and starts with an unverified admin in a temporary SQLite database created with Rossa’s schema builder.

The runnable Bun app lives in `../examples/yvee-bun/`; its app regression suite
is `yvee/yvee-bun.test.ts`. Standalone browser suites remain in `../browser/`,
and consumer TypeScript contracts remain in `../type-tests/`. Documentation
fence fixtures live in `docs-examples/` and are checked by `bun run test:docs`.

Run a group with `bun test ./test/storage` or `bun test ./test/core`.
