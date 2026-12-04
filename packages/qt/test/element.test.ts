import { expect, it } from "bun:test";
import { $, Elem } from "../src/index.js";

it("registers and receives a native event listener", () => {
  const target = new EventTarget();
  const element = new Elem(target as unknown as HTMLElement);
  let received = false;

  element.on("click", () => {
    received = true;
  });
  target.dispatchEvent(new Event("click"));

  expect(received).toBe(true);
});

it("attaches and removes a custom event through Elem", () => {
  const target = new EventTarget();
  const element = new Elem(target as unknown as HTMLElement);
  let received = 0;
  const handler = () => { received++; };

  element.on("yvee-custom", handler, true);
  target.dispatchEvent(new Event("yvee-custom"));
  element.remove_on("yvee-custom", handler, true);
  target.dispatchEvent(new Event("yvee-custom"));

  expect(received).toBe(1);
});

it("wraps an element passed directly to the selector", () => {
  const element = Object.assign(new EventTarget(), { id: "direct-target" });

  expect($(element as unknown as HTMLElement)?.e).toBe(
    element as unknown as HTMLElement,
  );
});

it("keeps attr.set attribute-oriented and supports explicit removal", () => {
  const attributes = new Map<string, string>();
  const element = new Elem({
    setAttribute(name: string, value: string) { attributes.set(name, value); },
    removeAttribute(name: string) { attributes.delete(name); },
    toggleAttribute(name: string, force: boolean) {
      if (force) attributes.set(name, "");
      else attributes.delete(name);
    },
  } as unknown as HTMLElement);
  element.attr.set({ disabled: true, title: true, "aria-hidden": false });

  expect(attributes.get("disabled")).toBe("");
  expect(attributes.get("title")).toBe("true");
  expect(attributes.get("aria-hidden")).toBe("false");
  element.attr.set({ disabled: false });
  expect(attributes.has("disabled")).toBe(false);
  element.attr.del("title");
  expect(attributes.has("title")).toBe(false);
});
