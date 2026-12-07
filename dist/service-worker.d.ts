/// <reference path="./assets.d.ts" />
interface ServiceWorkerOptions extends RegistrationOptions {
    scope: string;
}
interface OfflineServiceWorkerOptions {
    cacheId: string;
    version: string;
    /** Paths of public static assets to precache. */
    assets: readonly string[];
    /** Path of the public offline HTML document. */
    fallback: string;
    /** Navigation paths eligible for the fallback when the network is unavailable. */
    navigations: readonly string[];
}

/** Register an application-provided worker only when explicitly called in a secure browser. */
declare function registerServiceWorker(scriptURL: string, options: ServiceWorkerOptions): Promise<ServiceWorkerRegistration | undefined>;

/** Install an explicitly public, scope-bound offline policy in a service worker. */
declare function serveOffline(options: OfflineServiceWorkerOptions): void;

export { registerServiceWorker, serveOffline };
export type { OfflineServiceWorkerOptions, ServiceWorkerOptions };
