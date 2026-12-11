/** The Bun browser compiler shared by the CLI and source examples. */
export function buildBrowserGraph(options: Bun.BuildConfig): Promise<Bun.BuildOutput> {
  return Bun.build({
    ...options,
    target: "browser",
    format: "esm",
    splitting: true,
    throw: false,
  });
}
