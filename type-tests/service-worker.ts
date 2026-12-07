import { registerServiceWorker, serveOffline, type ServiceWorkerOptions, type OfflineServiceWorkerOptions } from "yvee/service-worker";

const registration: ServiceWorkerOptions = { scope: "/app/", type: "module" };
const offline: OfflineServiceWorkerOptions = {
  cacheId: "app", version: "1", assets: ["/app/app.js"], fallback: "/app/offline.html", navigations: ["/app/"],
};
const result: Promise<ServiceWorkerRegistration | undefined> = registerServiceWorker("/app/sw.js", registration);
// @ts-expect-error An explicit scope is required.
registerServiceWorker("/sw.js", {});
// @ts-expect-error Offline assets are an explicit list of paths.
const invalid: OfflineServiceWorkerOptions = { ...offline, assets: "app.js" };
void [serveOffline, result, invalid];
