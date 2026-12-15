import { expect, test } from "bun:test";
import { applyHead, StylesheetLoadError } from "@/yvee/rendering/head/browser";
import { combineHead, HeadDefaults } from "@/yvee/rendering/head/config";
import { waitForStylesheets } from "@/yvee/rendering/head/stylesheets";

class TestLink extends EventTarget {
  readonly tagName = "LINK";
  readonly dataset: Record<string, string> = {};
  readonly attrs = new Map<string, string>();
  constructor(private readonly detach = () => {}) { super(); }
  get disabled() { return this.attrs.has("disabled"); }
  getAttribute(name: string) { return this.attrs.get(name) ?? null; }
  hasAttribute(name: string) { return this.attrs.has(name); }
  setAttribute(name: string, value: string) { this.attrs.set(name, value); }
  toggleAttribute(name: string, enabled: boolean) { if (enabled) this.attrs.set(name, ""); else this.attrs.delete(name); }
  remove() { this.detach(); }
}

function withHead(testCase: (fixture: {
  links: TestLink[];
  deadlines: Map<number, () => void>;
  titles: string[];
  currentTitle: () => string;
}) => Promise<void>) {
  const globals = ["window", "document"] as const;
  const previous = globals.map(name => Object.getOwnPropertyDescriptor(globalThis, name));
  const links: TestLink[] = [], deadlines = new Map<number, () => void>();
  const titles: string[] = [];
  let nextTimer = 1, title = "Existing view";
  const doc = {
    get title() { return title; },
    set title(value: string) { title = value; titles.push(value); },
    baseURI: "https://example.test/",
    head: {
      querySelectorAll() { return []; },
      querySelector() { return null; },
      insertBefore(link: TestLink) { links.push(link); },
    },
    createElement(tag: string) {
      if (tag !== "link") throw new Error("Unexpected test markup: " + tag);
      const link = new TestLink(() => { const index = links.indexOf(link); if (index !== -1) links.splice(index, 1); });
      return link;
    },
  };
  const win = {
    setTimeout(callback: () => void, duration: number) {
      expect(duration).toBe(8000);
      const id = nextTimer++;
      deadlines.set(id, callback);
      return id;
    },
    clearTimeout(id: number) { deadlines.delete(id); },
    matchMedia(value: string) { return { matches: value === "screen" }; },
  };
  return (async () => {
    try {
      Object.defineProperty(globalThis, "window", { value: win, configurable: true });
      Object.defineProperty(globalThis, "document", { value: doc, configurable: true });
      await testCase({ links, deadlines, titles, currentTitle: () => title });
    } finally {
      globals.forEach((name, i) => {
        const descriptor = previous[i];
        if (descriptor) Object.defineProperty(globalThis, name, descriptor);
        else Reflect.deleteProperty(globalThis, name);
      });
    }
  })();
}
const settleSetup = () => Bun.sleep(0);
const staged = { keepExisting: true, deferTitle: true, hasAcceptedView: true };

test("head policy inherits app defaults, and page or Region can explicitly select a different policy", () => {
  const defaults = new HeadDefaults();
  defaults.head({ stylesheetFailure: "retain", css: "/app.css" });
  defaults.head({ title: "A separate contribution" });
  const page = combineHead(defaults.values, { css: "/page.css" });
  expect(page.stylesheetFailure).toBe("retain");
  expect(page.css).toEqual(["/app.css", "/page.css"]);
  expect(combineHead(page, { stylesheetFailure: "continue" }).stylesheetFailure).toBe("continue");
  expect(combineHead(combineHead({}, { stylesheetFailure: "continue" }), { stylesheetFailure: "retain" }).stylesheetFailure).toBe("retain");
  defaults.head({ stylesheetFailure: "continue" });
  expect(defaults.values.stylesheetFailure).toBe("continue");
});

test("stylesheet wait reports load, error, deadline and cancellation distinctly and clears its timers", () => withHead(async ({ deadlines }) => {
  const make = () => new TestLink() as unknown as HTMLLinkElement;
  const nodes = [make(), make(), make()];
  const group = waitForStylesheets(nodes);
  const canceled = waitForStylesheets([make()]);
  nodes[0]!.dispatchEvent(new Event("load"));
  nodes[1]!.dispatchEvent(new Event("error"));
  expect(deadlines.size).toBe(2);
  deadlines.values().next().value!();
  canceled.cancel();
  expect(await group.ready).toEqual(["load", "error", "deadline"]);
  expect(await canceled.ready).toEqual(["cancel"]);
  expect(deadlines.size).toBe(0);
}));

test("an opted-in required link error rejects immediately with no asset detail or incoming title", () => withHead(async ({ links, deadlines, titles, currentTitle }) => {
  const previous = new TestLink();
  links.push(previous);
  const head = applyHead({
    stylesheetFailure: "retain", title: "Incoming title", css: ["/requires-retry.css?private=marked", "/still-pending.css"],
  }, "incoming", staged);
  await settleSetup();
  expect(links).toHaveLength(3);
  expect(links[1]!.getAttribute("media")).toBe("not all");
  const result = head.ready.catch((error: unknown) => error);
  links[1]!.dispatchEvent(new Event("error"));
  const error = await result;
  expect(error).toBeInstanceOf(StylesheetLoadError);
  expect(error).toMatchObject({ code: "YVEE_STYLESHEET_UNAVAILABLE", reason: "error" });
  expect(String(error)).not.toContain("requires-retry");
  expect(String(error)).not.toContain("private=marked");
  expect(currentTitle()).toBe("Existing view");
  expect(titles).toEqual([]);
  expect(links).toEqual([previous]);
  expect(deadlines.size).toBe(0);
}));

test("strict required deadline removes all incoming nodes; a late load cannot restore them", () => withHead(async ({ links, deadlines }) => {
  const head = applyHead({
    stylesheetFailure: "retain", link: [
      { rel: "stylesheet", media: "screen", href: "/too-late.css" },
    ],
  }, "incoming", staged);
  await settleSetup();
  const stagedNode = links[0]!;
  expect(deadlines.size).toBe(1);
  const result = head.ready.catch((error: unknown) => error);
  deadlines.values().next().value!();
  expect(await result).toMatchObject({ reason: "deadline", code: "YVEE_STYLESHEET_UNAVAILABLE" });
  stagedNode.dispatchEvent(new Event("load"));
  expect(links).toHaveLength(0);
  expect(deadlines.size).toBe(0);
}));

test("optional, disabled and nonmatching authored media do not block a required successful link", () => withHead(async ({ links, deadlines }) => {
  const head = applyHead({
    stylesheetFailure: "retain", link: [
      { rel: "stylesheet", href: "/optional.css", "data-yvee-optional": true },
      { rel: "stylesheet", href: "/disabled.css", disabled: true },
      { rel: "stylesheet", href: "/print.css", media: "print" },
      { rel: "stylesheet", href: "/screen.css", media: "screen" },
    ],
  }, "incoming", staged);
  await settleSetup();
  expect(links).toHaveLength(4);
  expect(links.map(link => link.getAttribute("media"))).toEqual(new Array(4).fill("not all"));
  expect(deadlines.size).toBe(1);
  links[0]!.dispatchEvent(new Event("error"));
  links[3]!.dispatchEvent(new Event("load"));
  await expect(head.ready).resolves.toBeUndefined();
  expect(deadlines.size).toBe(0);
  head();
  expect(links).toHaveLength(0);
}));

test("legacy default and initial opted-in staging both continue after missing CSS", () => withHead(async ({ links, deadlines }) => {
  for (const [policy, options] of [
    [undefined, staged],
    ["continue", staged],
    ["retain", { ...staged, hasAcceptedView: false }],
  ] as const) {
    const head = applyHead({
      ...(policy ? { stylesheetFailure: policy } : {}), css: ["/missing.css", "/would-timeout.css"],
    }, "incoming", options);
    await settleSetup();
    expect(deadlines.size).toBe(2);
    links[0]!.dispatchEvent(new Event("error"));
    deadlines.values().next().value!();
    await expect(head.ready).resolves.toBeUndefined();
    expect(links).toHaveLength(2);
    head();
    expect(deadlines.size).toBe(0);
  }
}));

test("superseding a staged strict head before or after link creation does not emit a stylesheet failure", () => withHead(async ({ links, deadlines }) => {
  const untouched = applyHead({ stylesheetFailure: "retain", css: "/never-attached.css" }, "first", staged);
  untouched();
  await expect(untouched.ready).resolves.toBeUndefined();
  expect(links).toHaveLength(0);
  expect(deadlines.size).toBe(0);

  const superseded = applyHead({ stylesheetFailure: "retain", css: "/discard.css" }, "second", staged);
  await settleSetup();
  expect(links).toHaveLength(1);
  const stale = links[0]!;
  stale.dispatchEvent(new Event("error"));
  superseded();
  await expect(superseded.ready).resolves.toBeUndefined();
  stale.dispatchEvent(new Event("load"));
  expect(links).toHaveLength(0);
  expect(deadlines.size).toBe(0);
}));
