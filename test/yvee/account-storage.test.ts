import { afterEach, expect, it } from "bun:test";
import { BrowserStore } from "../../src/yvee/platform/storage";
import { accountStorageKey, clearAccountStorage } from "../../examples/account-storage/index";

const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
afterEach(() => {
  if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
  else Reflect.deleteProperty(globalThis, "window");
});

it("clears only the selected account's declared storage keys", () => {
  const values = new Map<string, string>();
  const localStorage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); },
  };
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { localStorage },
  });

  const local = new BrowserStore("localStorage");
  local.set(accountStorageKey("tenant/a", "preferences"), { theme: "dark" });
  local.set(accountStorageKey("tenant/a", "draft"), { body: "draft a" });
  local.set(accountStorageKey("tenant:b", "preferences"), { theme: "light" });

  clearAccountStorage(local, "tenant/a");

  expect(local.has(accountStorageKey("tenant/a", "preferences"))).toBe(false);
  expect(local.has(accountStorageKey("tenant/a", "draft"))).toBe(false);
  expect(local.get(accountStorageKey("tenant:b", "preferences"), value =>
    typeof value === "object" && value !== null && "theme" in value,
  ).value).toEqual({ theme: "light" });
});
