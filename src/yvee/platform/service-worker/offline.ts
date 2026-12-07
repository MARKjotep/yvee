import type { OfflineServiceWorkerOptions } from "./contracts";

type LifetimeEvent = Event & { waitUntil(promise: Promise<unknown>): void };
type WorkerFetchEvent = Event & { request: Request; respondWith(response: Promise<Response>): void };
type OfflineWorker = {
  registration: { scope: string };
  location: Location;
  addEventListener(type: "install" | "activate", listener: (event: LifetimeEvent) => void): void;
  addEventListener(type: "fetch", listener: (event: WorkerFetchEvent) => void): void;
};

/** Install an explicitly public, scope-bound offline policy in a service worker. */
export function serveOffline(options: OfflineServiceWorkerOptions): void {
  const worker = globalThis as unknown as OfflineWorker;
  if (!worker.registration?.scope || !worker.location || typeof worker.addEventListener !== "function") {
    throw new Error("serveOffline requires a service worker");
  }
  const scope = new URL(worker.registration.scope);
  if (scope.origin !== worker.location.origin || scope.search || scope.hash || !scope.pathname.endsWith("/")) {
    throw new Error("Invalid service worker scope");
  }
  if (typeof options.cacheId !== "string" || !options.cacheId || typeof options.version !== "string" || !options.version) {
    throw new Error("cacheId and version must be non-empty strings");
  }
  const path = (value: string): string => {
    if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || /[?#\\]/.test(value) || /%(?:2f|5c|2e)/i.test(value)) {
      throw new Error("Expected an exact origin-rooted path");
    }
    const url = new URL(value, scope.origin);
    if (url.origin !== scope.origin || url.pathname !== value || !url.pathname.startsWith(scope.pathname)) {
      throw new Error("Path must be within the service worker scope");
    }
    return url.href;
  };
  const list = (values: readonly string[]): string[] => {
    if (!Array.isArray(values)) throw new Error("Expected a path list");
    const urls = values.map(path);
    if (new Set(urls).size !== urls.length) throw new Error("Duplicate path");
    return urls;
  };
  const assets = list(options.assets);
  const navigations = list(options.navigations);
  const fallback = path(options.fallback);
  const resources = [...new Set([...assets, fallback])];
  const prefix = `yvee-offline:${encodeURIComponent(scope.href)}:${encodeURIComponent(options.cacheId)}:`;
  const cacheName = prefix + encodeURIComponent(options.version);
  const marker = new URL(`?yvee-offline-metadata=${encodeURIComponent(options.cacheId)}`, scope).href;
  const configuration = JSON.stringify({ assets: [...assets].sort(), fallback, navigations: [...navigations].sort() });

  const validate = (response: Response, html: boolean): void => {
    const policy = response.headers.get("cache-control") ?? "";
    const directives = policy.toLowerCase().split(",").map(part => part.trim().split("=")[0]);
    const vary = (response.headers.get("vary") ?? "").toLowerCase().split(",").map(part => part.trim());
    if (response.status !== 200 || response.redirected || response.type === "opaqueredirect" || !directives.includes("public") || directives.includes("private") || directives.includes("no-store") || vary.some(value => ["*", "cookie", "authorization", "proxy-authorization"].includes(value)) || (html && !/^text\/html(?:\s*;|\s*$)/i.test(response.headers.get("content-type") ?? ""))) {
      throw new Error("Invalid public offline response");
    }
  };

  worker.addEventListener("install", event => {
    event.waitUntil((async () => {
      const existing = (await caches.keys()).includes(cacheName);
      if (existing) {
        const cache = await caches.open(cacheName);
        const completed = await cache.match(marker);
        if (completed) {
          if (await completed.text() !== configuration) throw new Error("Offline cache version conflict");
          return;
        }
        await caches.delete(cacheName);
      }
      // Fetch and validate everything before creating a cache generation.
      const responses = await Promise.all(resources.map(async url => {
        const response = await fetch(url, { credentials: "omit", redirect: "error", cache: "reload" });
        validate(response, url === fallback);
        return response;
      }));
      const cache = await caches.open(cacheName);
      try {
        for (let index = 0; index < resources.length; index++) {
          await cache.put(resources[index]!, responses[index]!);
        }
        await cache.put(marker, new Response(configuration));
      } catch (error) {
        await caches.delete(cacheName);
        throw error;
      }
    })());
  });
  worker.addEventListener("activate", event => {
    event.waitUntil((async () => {
      const cache = await caches.open(cacheName);
      const completed = await cache.match(marker);
      if (!completed || await completed.text() !== configuration) throw new Error("Offline cache is incomplete");
      await Promise.all((await caches.keys()).filter(name => name.startsWith(prefix) && name !== cacheName).map(name => caches.delete(name)));
    })());
  });
  worker.addEventListener("fetch", event => {
    const request = event.request;
    const url = new URL(request.url);
    if (request.method !== "GET" || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname) || url.search || url.hash || request.headers.has("range") || request.headers.has("authorization")) return;
    if (request.mode === "navigate" && navigations.includes(url.href)) {
      event.respondWith((async () => {
        try { return await fetch(request); }
        catch (error) {
          if (request.signal.aborted || (error instanceof Error && error.name === "AbortError")) throw error;
          const response = await (await caches.open(cacheName)).match(fallback);
          if (!response) throw error;
          return response;
        }
      })());
    } else if (assets.includes(url.href) && request.credentials !== "include") {
      event.respondWith((async () => (await (await caches.open(cacheName)).match(url.href)) ?? fetch(request))());
    }
  });
}
