import { getServiceWorkerContainer } from "./browser-environment";
import type { ServiceWorkerOptions } from "./contracts";

/** Register an application-provided worker only when explicitly called in a secure browser. */
export async function registerServiceWorker(
  scriptURL: string,
  options: ServiceWorkerOptions,
): Promise<ServiceWorkerRegistration | undefined> {
  const container = getServiceWorkerContainer();
  if (!container) return undefined;

  if (typeof scriptURL !== "string" || !scriptURL ||
      !options || typeof options.scope !== "string") {
    throw new TypeError("A script URL and explicit scope ending in / are required");
  }

  const base = window.document.baseURI;
  const origin = window.location.origin;
  const script = new URL(scriptURL, base);
  const scope = new URL(options.scope, base);
  if (!scope.pathname.endsWith("/") || scope.search || scope.hash) {
    throw new TypeError("Service worker scope must end in / and have no query or fragment");
  }
  if (script.origin !== origin || scope.origin !== origin) {
    throw new TypeError("Service worker script and scope must be same-origin");
  }

  return container.register(scriptURL, options);
}
