import { expect, test } from "bun:test";
import type { IStateful } from "@/core/core.core";
import { DOM } from "@/dom/render/node.dom";
import { Wizard } from "@/dom/render/oz.dom";
import type { HeadCleanup } from "@/yvee/rendering/head";
import { restoreConnectedStyle, setConnectedStyle, type ConnectedStyleState } from "@/yvee/rendering/head/stylesheets";
import { applyHead } from "@/yvee/rendering/head";
import { RouteView } from "@/yvee/client/runtime/view";

function trackedHead(onCleanup: () => void, activate: () => Promise<void> = async () => {}): HeadCleanup {
  return Object.assign(onCleanup, {
    ready: Promise.resolve(),
    activate,
    cancel() {},
  });
}

test("parks and restores a replacement sheet through CSSOM when its load journal is stale", () => {
  const originalSheet = { media: { mediaText: "screen" }, disabled: false } as CSSStyleSheet;
  const replacementSheet = { media: { mediaText: "screen" }, disabled: false } as CSSStyleSheet;
  let attributeWrites = 0;
  const node = {
    isConnected: true,
    sheet: replacementSheet,
    getAttribute() { return "screen"; },
    setAttribute() { attributeWrites++; },
    removeAttribute() { attributeWrites++; },
    toggleAttribute() { attributeWrites++; },
  } as unknown as HTMLLinkElement;
  const state: ConnectedStyleState = {
    node,
    sheet: originalSheet,
    mediaText: "screen",
    disabled: false,
    authoredMedia: "screen",
    authoredDisabled: false,
  };

  setConnectedStyle(state, false);

  expect(state.sheet).toBe(replacementSheet);
  expect(replacementSheet.media.mediaText).toBe("not all");
  expect(replacementSheet.disabled).toBe(true);
  expect(attributeWrites).toBe(0);

  restoreConnectedStyle(state);

  expect(replacementSheet.media.mediaText).toBe("screen");
  expect(replacementSheet.disabled).toBe(false);
  expect(attributeWrites).toBe(0);
});

test("stale head activation cannot release a newer active route owner", async () => {
  let current = true;
  let releaseActivation!: () => void;
  let oldRemoved = 0;
  let newerRemoved = 0;
  let nextRemoved = 0;
  const root = { value: [], async flush() {} } as unknown as IStateful<unknown[]>;
  const view = new RouteView({ id: "app", root, isCurrent: () => current });
  view.active = trackedHead(() => { oldRemoved++; });
  const gate = new Promise<void>(resolve => { releaseActivation = resolve; });
  const next = trackedHead(() => { nextRemoved++; }, () => gate);

  const activation = view.activate(next, 1);
  const newer = trackedHead(() => { newerRemoved++; });
  view.active = newer;
  current = false;
  releaseActivation();
  await activation;

  expect(view.active).toBe(newer);
  expect(oldRemoved).toBe(0);
  expect(newerRemoved).toBe(0);
  expect(nextRemoved).toBe(1);
});

test("failed head activation rolls back the body and retains the outgoing owner", async () => {
  const root = { value: ["new"], async flush() {} } as unknown as IStateful<unknown[]>;
  const view = new RouteView({ id: "app", root, isCurrent: () => true });
  view.remember(["old"], { title: "Old" });
  let oldRemoved = 0;
  let nextRemoved = 0;
  const old = trackedHead(() => { oldRemoved++; });
  view.active = old;
  const next = trackedHead(() => { nextRemoved++; }, async () => { throw new Error("activation failed"); });

  await expect(view.activate(next, 1)).rejects.toThrow("activation failed");

  expect(root.value).toEqual(["old"]);
  expect(view.active).toBe(old);
  expect(oldRemoved).toBe(0);
  expect(nextRemoved).toBe(1);
});

test("rollback restoration cannot replace a newer owner while its head is waiting", async () => {
  const root = { value: ["new"], async flush() {} } as unknown as IStateful<unknown[]>;
  const view = new RouteView({ id: "app", root, isCurrent: () => true });
  view.remember(["old"], { title: "Old" });
  let releaseReady!: () => void;
  let readyStarted!: () => void;
  let restoredRemoved = 0;
  let newerRemoved = 0;
  const readyGate = new Promise<void>(resolve => { releaseReady = resolve; });
  const readyWaiter = new Promise<void>(resolve => { readyStarted = resolve; });
  const restored = trackedHead(() => { restoredRemoved++; }, async () => {});
  restored.ready = readyGate;
  const stage = view.stage.bind(view);
  view.stage = (() => {
    readyStarted();
    return restored;
  }) as typeof view.stage;
  const next = trackedHead(() => {}, async () => { throw new Error("activation failed"); });

  const activation = view.activate(next, 1);
  await readyWaiter;
  const newer = trackedHead(() => { newerRemoved++; });
  view.active = newer;
  releaseReady();
  await expect(activation).rejects.toThrow("activation failed");

  expect(view.active).toBe(newer);
  expect(newerRemoved).toBe(0);
  expect(restoredRemoved).toBe(1);
  view.stage = stage;
});

test("same-title route handoff keeps the new title and restores the pre-route title on final cleanup", async () => {
  const previousDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
  let fallbackTitle = "Initial";
  const titleNodes: Array<{ textContent: string; dataset: Record<string, string>; remove(): void }> = [];
  const documentMock = {
    baseURI: "https://example.test/",
    get title() { return titleNodes[0]?.textContent ?? fallbackTitle; },
    set title(value: string) { fallbackTitle = value; },
    createElement(tag: string) {
      if (tag !== "title") throw new Error(`Unexpected element: ${tag}`);
      const node = {
        textContent: "",
        dataset: {} as Record<string, string>,
        get isConnected() { return titleNodes.includes(node); },
        remove() {
          const index = titleNodes.indexOf(node);
          if (index >= 0) titleNodes.splice(index, 1);
        },
      };
      return node;
    },
    head: {
      querySelectorAll: (selector: string) => selector === "title" ? titleNodes : [],
      querySelector: (selector: string) => selector === "title" ? titleNodes[0] ?? null : null,
      insertBefore(node: (typeof titleNodes)[number], before: (typeof titleNodes)[number] | null) {
        const index = titleNodes.indexOf(node);
        if (index >= 0) titleNodes.splice(index, 1);
        const beforeIndex = before ? titleNodes.indexOf(before) : -1;
        titleNodes.splice(beforeIndex < 0 ? titleNodes.length : beforeIndex, 0, node);
      },
    },
  };
  Object.defineProperty(globalThis, "document", { configurable: true, value: documentMock });
  try {
    const outgoing = applyHead({ title: "Shared" }, "outgoing", { keepExisting: true, deferTitle: true });
    await outgoing.ready;
    await outgoing.activate();

    const incoming = applyHead({ title: "Shared" }, "incoming", { keepExisting: true, deferTitle: true });
    await incoming.ready;
    expect(documentMock.title).toBe("Shared");
    await incoming.activate();
    outgoing();
    expect(documentMock.title).toBe("Shared");

    incoming();
    expect(documentMock.title).toBe("Initial");

    const defaultHead = applyHead({ title: "Default" }, "default-owner");
    await defaultHead.ready;
    expect(documentMock.title).toBe("Default");
    defaultHead();
    expect(documentMock.title).toBe("Initial");
  } finally {
    if (previousDocument) Object.defineProperty(globalThis, "document", previousDocument);
    else Reflect.deleteProperty(globalThis, "document");
  }
});

test("ordinary title handoff cannot lose a rendered outgoing title node", async () => {
  class FakeTitleElement {
    dataset: Record<string, string> = {};
    constructor(public textContent: string) {}
    get isConnected() { return titleNodes.includes(this); }
    remove() {
      const index = titleNodes.indexOf(this);
      if (index >= 0) titleNodes.splice(index, 1);
    }
  }
  class FakeStyleElement {}
  class FakeLinkElement {}
  const previousDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
  const previousTitleElement = Object.getOwnPropertyDescriptor(globalThis, "HTMLTitleElement");
  const previousStyleElement = Object.getOwnPropertyDescriptor(globalThis, "HTMLStyleElement");
  const previousLinkElement = Object.getOwnPropertyDescriptor(globalThis, "HTMLLinkElement");
  const previousRPS = Wizard.RPS;
  let fallbackTitle = "Initial";
  const titleNodes: FakeTitleElement[] = [];
  const documentMock = {
    baseURI: "https://example.test/",
    get title() { return titleNodes[0]?.textContent ?? fallbackTitle; },
    set title(value: string) { fallbackTitle = value; },
    createElement(tag: string) {
      if (tag === "title") return new FakeTitleElement("");
      if (tag === "template") {
        let markup = "";
        return {
          content: { children: [] as FakeTitleElement[] },
          set innerHTML(value: string) {
            markup = value;
            this.content.children = markup.includes("<title") ? [new FakeTitleElement("Rendered")] : [];
          },
        };
      }
      throw new Error(`Unexpected element: ${tag}`);
    },
    head: {
      querySelectorAll: (selector: string) => selector === "title" ? titleNodes : [],
      querySelector: (selector: string) => selector === "title" ? titleNodes[0] ?? null : null,
      insertBefore(node: FakeTitleElement, before: FakeTitleElement | null) {
        const index = titleNodes.indexOf(node);
        if (index >= 0) titleNodes.splice(index, 1);
        const beforeIndex = before ? titleNodes.indexOf(before) : -1;
        titleNodes.splice(beforeIndex < 0 ? titleNodes.length : beforeIndex, 0, node);
      },
    },
  };
  Object.defineProperty(globalThis, "document", { configurable: true, value: documentMock });
  Object.defineProperty(globalThis, "HTMLTitleElement", { configurable: true, value: FakeTitleElement });
  Object.defineProperty(globalThis, "HTMLStyleElement", { configurable: true, value: FakeStyleElement });
  Object.defineProperty(globalThis, "HTMLLinkElement", { configurable: true, value: FakeLinkElement });
  try {
    const outgoing = applyHead({ elements: [new DOM("title", {}, ["Rendered"])] }, "rendered", { keepExisting: true, deferTitle: true });
    await outgoing.ready;
    await outgoing.activate();
    expect(documentMock.title).toBe("Rendered");
    const renderedNode = titleNodes.at(-1)!;

    const failed = applyHead({ title: "Failed", elements: [new DOM("div", {}, ["content"])] }, "failed", { keepExisting: true, deferTitle: true });
    await failed.ready;
    Wizard.RPS = async () => { throw new Error("binding failed"); };
    await expect(failed.activate()).rejects.toThrow("binding failed");
    failed();
    expect(documentMock.title).toBe("Rendered");
    expect(renderedNode.isConnected).toBe(true);
    Wizard.RPS = previousRPS;

    const incoming = applyHead({ title: "Next" }, "ordinary", { keepExisting: true, deferTitle: true });
    await incoming.ready;
    await incoming.activate();
    outgoing();
    expect(documentMock.title).toBe("Next");

    incoming();
    expect(documentMock.title).toBe("Initial");
  } finally {
    Wizard.RPS = previousRPS;
    for (const [key, descriptor] of [
      ["document", previousDocument],
      ["HTMLTitleElement", previousTitleElement],
      ["HTMLStyleElement", previousStyleElement],
      ["HTMLLinkElement", previousLinkElement],
    ] as const) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
