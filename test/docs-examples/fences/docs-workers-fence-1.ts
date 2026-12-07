// @docs-example source=docs/workers.md fence=1 part=main
// @docs-example-body-start
import { registerServiceWorker } from "yvee/service-worker";

const registration = await registerServiceWorker("/catalog/sw.js", {
  scope: "/catalog/",
  type: "module",
});
// @docs-example-body-end
