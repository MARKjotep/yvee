import { expect, it } from "bun:test";
import { delegate } from "../src/index.js";

it("matches the nearest descendant, removes once on a match, and honors abort", () => {
  const root = new EventTarget();
  const button = { nodeType: 1, matches: (selector: string) => selector === "button" };
  const label = { nodeType: 1, matches: () => false };
  const emit = (path: object[]) => {
    const event = new Event("click");
    Object.defineProperty(event, "composedPath", { value: () => path });
    root.dispatchEvent(event);
  };
  const matched: Element[] = [];
  const stop = delegate(root as unknown as Document, "click", "button", (event, element) => {
    expect(event.type).toBe("click");
    matched.push(element);
  }, { once: true });
  emit([label, root, button]);
  emit([label, button, root]);
  emit([button, root]);
  expect(matched).toEqual([button]);
  stop();

  const controller = new AbortController();
  let hits = 0;
  delegate(root as unknown as Document, "click", "button", () => { hits++; }, { signal: controller.signal });
  emit([button, root]);
  controller.abort();
  emit([button, root]);
  expect(hits).toBe(1);
});
