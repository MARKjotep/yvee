# Yvee starter

This is a local Bun SSR application. Install Bun 1.4.5, then run:

~~~sh
bun install
bun run dev
~~~

Open the loopback address printed by the server. Edit a route or stylesheet to rebuild and restart; refresh the browser to see the change. A failed compile keeps the previous build running. If the replacement exits in the first 400 ms, dev restarts the previous generation. This is not zero-downtime, a readiness probe, or HMR.

For a production-mode build, run `bun run build`; it prints the completed generation directory. Run `bun run start` in the app, or pass the exact directory with `yvee start <generation>`. The host defaults to `127.0.0.1:3000`; use `--port` on start/dev or set `PORT`. Use `yvee build --base /portal` to build under a nested mount. Keep the entire generation together when moving or rolling it back. This example does not provision a public host or terminate TLS.

CSS defaults to standalone files. The starter adds stylesheet URLs from
`manifest.json` as HTML links, so it works in either mode. Use
`yvee build --css bundle` to let Bun combine CSS, or set `"css": "bundle"`
in `yvee.config.json`. Its `$schema` field enables editor suggestions after
you install dependencies. In file mode, a default CSS import can supply a
`<link href>` URL directly. Relative CSS references are not rewritten in
that mode. Per-target externals go in `external.browser` and
`external.server` in the same config.
