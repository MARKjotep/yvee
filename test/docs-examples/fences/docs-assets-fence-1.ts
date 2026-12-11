// @docs-example source=docs/assets.md fence=2 part=main
// @docs-example-body-start
const result = await Bun.build({
  entrypoints: ["src/client.ts"],
  outdir: "dist/client",
  target: "browser",
  format: "esm",
  splitting: true,
  publicPath: "/app/",
  loader: { ".css": "file" },
  naming: { asset: "[name]-[hash].[ext]" },
});
if (!result.success) throw new AggregateError(result.logs, "Browser build failed");
export {};
// @docs-example-body-end
