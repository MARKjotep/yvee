// @docs-example source=docs/assets.md fence=2 part=main
// @docs-example-body-start
import { Oven } from "@xyrah/oven";

await new Oven({
  files: ["src/client.ts"], // Explicit browser application entrypoint(s).
  dir: process.cwd(),       // App source root.
  out: "dist/client",      // Isolated application output directory.
  target: "browser",
  hashAsset: true,
  build: {
    format: "esm",
    publicPath: "/app/",   // Must match the host's application mount.
  },
}).build();
// @docs-example-body-end
