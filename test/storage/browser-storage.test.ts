import { expect, it } from "bun:test";
import { BrowserStore } from "../../src/yvee/platform/storage";

it("stores direct values, preserves null, and removes stored keys", () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); },
  };
  Object.defineProperty(globalThis, "window", { configurable: true, value: { localStorage: storage } });
  try {
    const local = new BrowserStore("localStorage");
    local.set("profile", { name: "Ada" });
    expect(local.has("profile")).toBe(true);
    expect(local.get("profile").value).toEqual({ name: "Ada" });
    local.set("nullable", null);
    expect(local.get("nullable", "fallback").value).toBeNull();
    local.remove("profile");
    expect(local.has("profile")).toBe(false);
    expect(local.get("missing", false).value).toBe(false);
    values.set("broken", "{bad JSON");
    expect(local.get("broken", "fallback").value).toBe("fallback");
    storage.setItem = () => { throw new Error("quota exceeded"); };
    expect(() => local.set("full", 1)).toThrow("quota exceeded");
  } finally {
    if (previous) Object.defineProperty(globalThis, "window", previous);
    else Reflect.deleteProperty(globalThis, "window");
  }
});

it("falls back when the storage getter is denied and propagates write failures", () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
  const denied = new DOMException("storage access denied", "SecurityError");
  const blockedWindow = {};
  Object.defineProperty(blockedWindow, "localStorage", {
    configurable: true,
    get() { throw denied; },
  });
  Object.defineProperty(globalThis, "window", { configurable: true, value: blockedWindow });

  try {
    const local = new BrowserStore("localStorage");
    expect(local.get("theme", "light").value).toBe("light");
    expect(() => local.set("theme", "dark")).toThrow("storage access denied");
  } finally {
    if (previous) Object.defineProperty(globalThis, "window", previous);
    else Reflect.deleteProperty(globalThis, "window");
  }
});

it("propagates quota and security exceptions from setItem", () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
  let failure: DOMException;
  const storage = {
    getItem: () => null,
    setItem: () => { throw failure; },
    removeItem: () => {},
  };
  Object.defineProperty(globalThis, "window", { configurable: true, value: { localStorage: storage } });

  try {
    const local = new BrowserStore("localStorage");
    failure = new DOMException("storage quota exceeded", "QuotaExceededError");
    expect(() => local.set("full", 1)).toThrow("storage quota exceeded");
    failure = new DOMException("storage write denied", "SecurityError");
    expect(() => local.set("blocked", 1)).toThrow("storage write denied");
  } finally {
    if (previous) Object.defineProperty(globalThis, "window", previous);
    else Reflect.deleteProperty(globalThis, "window");
  }
});

for (const name of ["localStorage", "sessionStorage"] as const) {
  it(`${name} exposes failed optional writes and removals to the caller`, () => {
    const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
    const denied = new DOMException("access denied", "SecurityError");
    const quota = new DOMException("quota exceeded", "QuotaExceededError");
    const blockedWindow = {};
    Object.defineProperty(blockedWindow, name, { configurable: true, get() { throw denied; } });
    Object.defineProperty(globalThis, "window", { configurable: true, value: blockedWindow });

    try {
      const store = new BrowserStore(name);
      const staged = store.get("theme", "light").set("dark");
      expect(() => store.set("theme", "dark")).toThrow(denied);
      expect(() => staged.save()).toThrow(denied);
      expect(() => store.remove("theme")).toThrow(denied);
      expect(() => staged.remove()).toThrow(denied);

      const storage = {
        getItem: () => null,
        setItem: () => { throw quota; },
        removeItem: () => { throw denied; },
      };
      Object.defineProperty(blockedWindow, name, { configurable: true, value: storage });
      expect(() => store.set("theme", "dark")).toThrow(quota);
      expect(() => staged.save()).toThrow(quota);
      expect(staged.value).toBe("dark");
      expect(() => store.remove("theme")).toThrow(denied);
      expect(() => staged.remove()).toThrow(denied);

      const circular: { self?: unknown } = {};
      circular.self = circular;
      expect(() => store.set("circular", circular)).toThrow(TypeError);
    } finally {
      if (previous) Object.defineProperty(globalThis, "window", previous);
      else Reflect.deleteProperty(globalThis, "window");
    }
  });
}
