export interface ServiceWorkerOptions extends RegistrationOptions {
  scope: string;
}

export interface OfflineServiceWorkerOptions {
  cacheId: string;
  version: string;
  /** Paths of public static assets to precache. */
  assets: readonly string[];
  /** Path of the public offline HTML document. */
  fallback: string;
  /** Navigation paths eligible for the fallback when the network is unavailable. */
  navigations: readonly string[];
}
