import { expect, it } from "bun:test";
import { RecState, Stateful } from "../../src/core/core.core";

it("stores a __proto__ record key as an own data property without changing the prototype", () => {
  const record = RecState<Record<string, unknown>>({});
  const initialPrototype = Object.getPrototypeOf(record.value);
  let notifications = 0;
  (record as Stateful<Record<string, unknown>>).addEventListener("updated", () => notifications++);
  const value = { polluted: true };

  record.set("__proto__", value);

  expect(Object.getPrototypeOf(record.value)).toBe(initialPrototype);
  expect(Object.hasOwn(record.value, "__proto__")).toBe(true);
  expect(Object.getOwnPropertyDescriptor(record.value, "__proto__")).toEqual({
    value,
    writable: true,
    enumerable: true,
    configurable: true,
  });
  expect(record.entries()).toEqual([["__proto__", value]]);
  expect(notifications).toBe(1);

  record.set("__proto__", value);
  expect(notifications).toBe(1);
});
