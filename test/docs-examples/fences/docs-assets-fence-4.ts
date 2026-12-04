// @docs-example source=docs/assets.md fence=4 part=main
// @docs-example-body-start
function cacheControlFor(pathname: string, immutableAssetPaths: ReadonlySet<string>): string {
  return immutableAssetPaths.has(pathname)
    ? "public, max-age=31536000, immutable"
    : "no-cache"; // In particular, mutable HTML and route documents revalidate.
}
// @docs-example-body-end
