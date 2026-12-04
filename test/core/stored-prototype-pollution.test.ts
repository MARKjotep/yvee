import { expect, it } from "bun:test";
import { Stored } from "../../src/core/scope/stored";

it("does not mutate Object.prototype through an inherited Stored key", () => {
  const stored = new Stored<Record<PropertyKey, unknown>>({});
  const initialPrototype = Object.getPrototypeOf(Object.prototype);
  const value = { storedPrototypePollutionSentinel: true };
  const setInherited = stored.set.bind(stored) as (
    key: PropertyKey,
    prop: PropertyKey,
    value: unknown,
  ) => void;

  try {
    expect(() => setInherited("__proto__", "__proto__", value)).toThrow("__proto__ not bound");
    expect(Object.getPrototypeOf(Object.prototype)).toBe(initialPrototype);
    expect(({} as Record<string, unknown>).storedPrototypePollutionSentinel).toBeUndefined();
  } finally {
    Object.setPrototypeOf(Object.prototype, initialPrototype);
  }
});

it("still updates nested properties on own Stored keys", () => {
  const stored = new Stored({ settings: { theme: "light" } });

  stored.set("settings", "theme", "dark");

  expect(stored.__.settings.theme).toBe("dark");
});

it("does not invoke inherited setters when updating nested Stored properties", () => {
  const victim = {};
  const originalPrototype = Object.getPrototypeOf(victim);
  let setterInvoked = false;
  const prototype = Object.defineProperty({}, "hostile", {
    set(value: object) {
      setterInvoked = true;
      Object.setPrototypeOf(victim, value);
    },
  });
  const nested = Object.create(prototype) as Record<string, unknown>;
  const stored = new Stored({ nested });
  const setNested = stored.set.bind(stored) as (
    key: PropertyKey,
    prop: PropertyKey,
    value: unknown,
  ) => void;

  expect(() => setNested("nested", "hostile", { polluted: true })).toThrow("hostile not bound");
  expect(setterInvoked).toBe(false);
  expect(Object.getPrototypeOf(victim)).toBe(originalPrototype);
});

it("rejects nested __proto__ writes even when the top-level key is own", () => {
  const nested = { safe: true };
  const nestedPrototype = Object.getPrototypeOf(nested);
  const state: Record<PropertyKey, unknown> = {};
  Object.defineProperty(state, "__proto__", {
    configurable: true,
    enumerable: true,
    value: nested,
    writable: true,
  });

  const stored = new Stored(state);
  const setNested = stored.set.bind(stored) as (
    key: PropertyKey,
    prop: PropertyKey,
    value: unknown,
  ) => void;
  const objectPrototype = Object.getPrototypeOf(Object.prototype);
  const pollution = { storedNestedPollutionSentinel: true };

  expect(Object.hasOwn(stored.__, "__proto__")).toBe(true);
  expect(stored.__["__proto__"]).toBe(nested);
  expect(() => setNested("__proto__", "__proto__", pollution)).toThrow("__proto__");
  expect(Object.getPrototypeOf(nested)).toBe(nestedPrototype);
  expect(Object.getPrototypeOf(Object.prototype)).toBe(objectPrototype);
  expect(({} as Record<string, unknown>).storedNestedPollutionSentinel).toBeUndefined();
  expect(stored.__["__proto__"]).toBe(nested);
});
