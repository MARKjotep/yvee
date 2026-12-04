import { expect, it } from "bun:test";
import { $, $all } from "../src/query.js";
import type { QueryRoot } from "../src/query.js";

function element(name: string) {
  const classes = new Set<string>();
  const attrs = new Map<string, string>();
  return {
    nodeType: 1,
    name,
    textContent: "",
    classList: {
      add: (...values: string[]) => values.forEach(value => classes.add(value)),
      remove: (...values: string[]) => values.forEach(value => classes.delete(value)),
      contains: (value: string) => classes.has(value),
    },
    matches: (selector: string) => selector === `.${name}`,
    querySelectorAll: () => [],
    setAttribute: (key: string, value: string) => attrs.set(key, value),
    removeAttribute: (key: string) => attrs.delete(key),
    getAttribute: (key: string) => attrs.get(key),
    toggleAttribute: (key: string, force: boolean) => force ? attrs.set(key, "") : attrs.delete(key),
    attrs,
    classes,
  } as unknown as HTMLElement & { name: string; attrs: Map<string, string>; classes: Set<string> };
}

function rootFor(all: Element[], one = all[0]): QueryRoot {
  return {
    querySelector: () => one ?? null,
    querySelectorAll: () => all,
  } as unknown as QueryRoot;
}

it("infers tag types and retains explicit generic query calls", () => {
  const root = rootFor([element("button")]);
  const button = $("button", root);
  const explicit = $<HTMLButtonElement>("button", root);
  if (button) button.e.disabled = true;
  if (explicit) explicit.e.disabled = true;
  // @ts-expect-error button queries infer HTMLButtonElement
  button?.e.href;
});

it("queries an explicit root and keeps that root for Elem.all", () => {
  const first = element("first");
  const second = element("second");
  const root = rootFor([first, second], second);
  const selected = $(".target", root);
  expect(selected?.e).toBe(second);
  expect(selected?.all).toEqual([first, second]);
});

it("escapes object selector values with an explicit DOM root", () => {
  const target = element("target");
  const selectors: string[] = [];
  const root = {
    querySelector(selector: string) {
      selectors.push(selector);
      return target;
    },
  } as unknown as QueryRoot;
  expect($({ id: 'a"b\\c', class: "flag:x  ready" }, root)?.e).toBe(target);
  expect(selectors).toEqual([String.raw`[id="a\22 b\5c c"][class~="flag:x"][class~="ready"]`]);
});

it("creates ordered deduplicated snapshots from elements and iterables", () => {
  const first = element("first");
  const second = element("second");
  expect([...$all([first, second, first])]).toEqual([first, second]);
  expect([...$all(first)]).toEqual([first]);
  expect($all([]).length).toBe(0);
  expect($all(".missing", rootFor([])).length).toBe(0);
});

it("supports collection ordering, traversal, filtering, and basic chaining", () => {
  const child = element("child");
  const parent = element("parent");
  (parent as unknown as { querySelectorAll: () => Element[] }).querySelectorAll = () => [child];
  const collection = $all([parent, child]);
  expect(collection.length).toBe(2);
  expect(collection.first).toBe(parent);
  expect(collection.at(-1)).toBe(child);
  expect(collection.filter(".child").first).toBe(child);
  expect(collection.find("span").length).toBe(1);
  collection.add("active").attr("data-state", "ready").text("ok");
  expect(parent.classes.has("active")).toBe(true);
  expect(parent.getAttribute("data-state")).toBe("ready");
  expect(collection.text()).toEqual(["ok", "ok"]);
});

it("keeps attribute writes on the shared validation and boolean policy", () => {
  const input = element("input");
  const collection = $all(input);
  collection.attr("disabled", true);
  expect(input.attrs.get("disabled")).toBe("");
  collection.attr("disabled", false);
  expect(input.attrs.has("disabled")).toBe(false);
  expect(() => collection.attr("onclick", "alert(1)")).toThrow();
  expect(() => collection.attr("href", "javascript:alert(1)")).toThrow();
});
