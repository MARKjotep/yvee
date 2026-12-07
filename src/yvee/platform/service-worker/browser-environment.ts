/** Resolve registration support lazily so SSR and unused imports have no browser effects. */
export function getServiceWorkerContainer(): ServiceWorkerContainer | undefined {
  if (typeof window === "undefined" || !window.isSecureContext) return undefined;
  return window.navigator.serviceWorker;
}
