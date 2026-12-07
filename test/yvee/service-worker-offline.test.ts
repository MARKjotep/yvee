import { afterEach, expect, test } from "bun:test";
import { serveOffline } from "../../src/yvee/platform/service-worker/offline";

const original = { registration: (globalThis as any).registration, location: (globalThis as any).location, addEventListener: globalThis.addEventListener, caches: globalThis.caches, fetch: globalThis.fetch };
afterEach(() => { Object.assign(globalThis, original); });

function setup() {
  const handlers = new Map<string, (event: any) => void>();
  const stores = new Map<string, Map<string, Response>>();
  const calls: Array<{ input: Request | string; init?: RequestInit }> = [];
  let network: (request: Request) => Promise<Response> = async request => new Response(request.url, { headers: { "cache-control": "public, max-age=60", "content-type": "text/html" } });
  Object.assign(globalThis, {
    registration: { scope: "https://example.com/app/" }, location: new URL("https://example.com/app/sw.js"),
    addEventListener: (type: string, callback: (event: any) => void) => handlers.set(type, callback),
    fetch: (input: Request | string, init?: RequestInit) => { calls.push({ input, init }); return network(typeof input === "string" ? new Request(input) : input); },
    caches: {
      keys: async () => [...stores.keys()], delete: async (name: string) => stores.delete(name),
      open: async (name: string) => {
        if (!stores.has(name)) stores.set(name, new Map());
        const entries = stores.get(name)!;
        return { match: async (key: string) => entries.get(key)?.clone(), put: async (key: string, response: Response) => { entries.set(key, response.clone()); } };
      },
    },
  });
  const lifecycle = async (type: string) => { let pending: Promise<unknown> | undefined; handlers.get(type)!({ waitUntil: (p: Promise<unknown>) => { pending = p; } }); await pending; };
  const request = (req: Request) => { let response: Promise<Response> | undefined; handlers.get("fetch")!({ request: req, respondWith: (p: Promise<Response>) => { response = p; } }); return response; };
  return { stores, calls, lifecycle, request, network: (fn: typeof network) => { network = fn; } };
}
const options = { cacheId: "app", version: "1", assets: ["/app/a.js"], fallback: "/app/offline.html", navigations: ["/app/"] };

test("validates scoped exact paths and duplicates", () => {
  setup();
  for (const bad of ["/other/x", "/app/a?x=1", "/app/%2fsecret", "//evil/x", "/app/../x"]) expect(() => serveOffline({ ...options, assets: [bad] })).toThrow();
  expect(() => serveOffline({ ...options, assets: ["/app/a", "/app/a"] })).toThrow();
});

test("precaches public responses without credentials and handles only eligible requests", async () => {
  const env = setup(); serveOffline(options); await env.lifecycle("install");
  expect(env.calls.every(r => r.init?.credentials === "omit" && r.init?.redirect === "error" && r.init?.cache === "reload")).toBe(true);
  const asset = new Request("https://example.com/app/a.js");
  Object.defineProperty(asset, "credentials", { value: "same-origin" });
  expect(await (await env.request(asset))?.text()).toContain("a.js");
  for (const req of [new Request("https://example.com/app/a.js?q=1"), new Request("https://example.com/app/a.js", { method: "POST" }), new Request("https://example.com/app/a.js", { headers: { range: "bytes=0-1" } }), new Request("https://example.com/app/a.js", { credentials: "include" }), new Request("https://example.com/app/a.js", { headers: { authorization: "secret" } }), new Request("https://example.com/other/a.js")]) expect(env.request(req)).toBeUndefined();
});

test("rejects unsafe responses and retains existing generation on install failure or conflict", async () => {
  const env = setup(); serveOffline(options); await env.lifecycle("install");
  const previous = [...env.stores.keys()];
  for (const headers of [{ "cache-control": "private" }, { "cache-control": "public, no-store" }, { "cache-control": "public", vary: "Cookie" }, { "cache-control": "public", vary: "*" }, { "cache-control": "public", "content-type": "application/json" }]) {
    env.network(async () => new Response("bad", { headers })); serveOffline({ ...options, version: Math.random().toString() }); await expect(env.lifecycle("install")).rejects.toThrow(); expect([...env.stores.keys()]).toEqual(previous);
  }
  serveOffline({ ...options, assets: [] }); await expect(env.lifecycle("install")).rejects.toThrow("conflict"); expect([...env.stores.keys()]).toEqual(previous);
});

test("activation prunes only the same owner", async () => {
  const env = setup(); serveOffline(options); await env.lifecycle("install");
  serveOffline({ ...options, cacheId: "other" }); await env.lifecycle("install");
  serveOffline({ ...options, version: "2" }); await env.lifecycle("install"); await env.lifecycle("activate");
  expect(env.stores.size).toBe(2); expect([...env.stores.keys()].some(key => key.endsWith(":1") && key.includes("other"))).toBe(true);
});

test("navigation preserves HTTP errors, falls back only on network failure, and propagates abort", async () => {
  const env = setup(); serveOffline(options); await env.lifecycle("install");
  const nav = (signal?: AbortSignal) => ({ url: "https://example.com/app/", method: "GET", mode: "navigate", headers: new Headers(), signal: signal ?? new AbortController().signal } as Request);
  env.network(async () => new Response("server error", { status: 503 })); expect((await env.request(nav()))?.status).toBe(503);
  env.network(async () => { throw new TypeError("offline"); }); expect(await (await env.request(nav()))?.text()).toContain("offline.html");
  const controller = new AbortController(); controller.abort(); await expect(env.request(nav(controller.signal))!).rejects.toThrow();
});

test("rejects HTTP errors and redirected responses before creating a cache", async () => {
  const env = setup();
  env.network(async () => new Response("missing", { status: 404, headers: { "cache-control": "public" } }));
  serveOffline(options); await expect(env.lifecycle("install")).rejects.toThrow(); expect(env.stores.size).toBe(0);
  env.network(async () => { const response = new Response("redirected", { headers: { "cache-control": "public", "content-type": "text/html" } }); Object.defineProperty(response, "redirected", { value: true }); return response; });
  await expect(env.lifecycle("install")).rejects.toThrow(); expect(env.stores.size).toBe(0);
});
