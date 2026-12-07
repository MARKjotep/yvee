// @docs-example source=docs/workers.md fence=2 part=main
// @docs-example-body-start
import { serveOffline } from "yvee/service-worker";

serveOffline({
  cacheId: "catalog",
  version: "release-42",
  assets: ["/catalog/assets/app.abc123.js", "/catalog/assets/style.abc123.css"],
  fallback: "/catalog/offline.html",
  navigations: ["/catalog/", "/catalog/help"],
});
// @docs-example-body-end
