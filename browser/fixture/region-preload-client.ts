import { Page } from "../../src/yvee/pages/page";
import { preloadRegion } from "../../src/yvee/client/regions";

const page = new Page();
page.regions = {
  analytics: async () => ({
    default: () => undefined,
    head: { css: "/region-preload.css" },
  }),
};

declare global {
  interface Window {
    preloadRegionFixture(): Promise<void>;
  }
}

window.preloadRegionFixture = () => preloadRegion(page, "analytics");
