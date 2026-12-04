// @docs-example source=docs/assets.md fence=1 part=main
// @docs-example-body-start
import { preloadRegion, type Page } from "yvee";

async function warmAnalytics(page: Page, signal: AbortSignal) {
  await preloadRegion(page, "analytics", { signal });
}
// @docs-example-body-end
