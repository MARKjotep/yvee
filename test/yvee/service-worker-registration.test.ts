import { afterEach, expect, test } from "bun:test";
import { registerServiceWorker } from "../../src/yvee/platform/service-worker/register";

const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
afterEach(() => {
  if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
  else Reflect.deleteProperty(globalThis, "window");
});

function setWindow(value: unknown) {
  Object.defineProperty(globalThis, "window", { configurable: true, value });
}

function browser(register?: (...args: any[]) => unknown, secure = true) {
  setWindow({
    isSecureContext: secure,
    navigator: register ? { serviceWorker: { register } } : {},
    document: { baseURI: "https://example.com/catalog/page" },
    location: { origin: "https://example.com" },
  });
}

test("import and server invocation have no browser effects", async () => {
  let reads = 0;
  Object.defineProperty(globalThis, "window", { configurable: true, get() { reads++; return undefined; } });
  await import(`../../src/yvee/platform/service-worker/register?import-test=${Date.now()}`);
  expect(reads).toBe(0);
  expect(await registerServiceWorker("/sw.js", { scope: "/" })).toBeUndefined();
  expect(reads).toBe(1);
});

test("unsupported and insecure browsers do not register", async () => {
  let calls = 0;
  browser();
  expect(await registerServiceWorker("/sw.js", { scope: "/" })).toBeUndefined();
  browser(() => { calls++; }, false);
  expect(await registerServiceWorker("/sw.js", { scope: "/" })).toBeUndefined();
  expect(calls).toBe(0);
});

test("passes nested scope and options through and returns native registration", async () => {
  const registration = {} as ServiceWorkerRegistration;
  const options = { scope: "/catalog/", type: "module" as const, updateViaCache: "none" as const };
  let received: unknown[] = [];
  browser((...args) => { received = args; return Promise.resolve(registration); });
  expect(await registerServiceWorker("/catalog/sw.js", options)).toBe(registration);
  expect(received).toEqual(["/catalog/sw.js", options]);
});

test("preserves native registration failures", async () => {
  const error = new Error("native failure");
  browser(() => Promise.reject(error));
  await expect(registerServiceWorker("/sw.js", { scope: "/" })).rejects.toBe(error);
});

test("rejects invalid or cross-origin configuration before registration", async () => {
  let calls = 0;
  browser(() => { calls++; });
  await expect(registerServiceWorker("https://other.example/sw.js", { scope: "/" })).rejects.toThrow();
  await expect(registerServiceWorker("/sw.js", { scope: "https://other.example/" })).rejects.toThrow();
  await expect(registerServiceWorker("/sw.js", { scope: "/catalog" })).rejects.toThrow();
  await expect(registerServiceWorker("", { scope: "/" })).rejects.toThrow();
  expect(calls).toBe(0);
});
