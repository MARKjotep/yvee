import { afterEach, beforeEach, expect, it } from "bun:test";

class CommitElement extends EventTarget {
  isConnected = true;
  writes = 0;
  constructor(public id: string, private html = "") { super(); }
  get innerHTML() { return this.html; }
  set innerHTML(value: string) { this.writes++; this.html = value; }
}

const elements = new Map<string, CommitElement>();
const browserWindow = new EventTarget() as EventTarget & { requestAnimationFrame: (callback: FrameRequestCallback) => number };
browserWindow.requestAnimationFrame = callback => setTimeout(() => callback(Date.now()), 0) as unknown as number;
const browserDocument = new EventTarget() as EventTarget & { getElementById: (id: string) => CommitElement | null };
browserDocument.getElementById = id => elements.get(id) ?? null;
const globalNames = ["Element", "HTMLElement", "window", "document"] as const;
const originalGlobals = new Map(globalNames.map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
const install = () => Object.assign(globalThis, { Element: CommitElement, HTMLElement: CommitElement, window: browserWindow, document: browserDocument });
const restore = () => {
  for (const name of globalNames) {
    const descriptor = originalGlobals.get(name);
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else Reflect.deleteProperty(globalThis, name);
  }
};

install();
const { State } = await import("../../src/core/state/stateful.core");
const { dom } = await import("../../src/dom/render/node.dom");
const { renderDom } = await import("../../src/dom/render/render.dom");
const { Wizard } = await import("../../src/dom/render/oz.dom");
const { Idm } = await import("../../src/dom/render/idm.dom");
restore();

beforeEach(() => { elements.clear(); install(); });
afterEach(restore);

it("does not commit an async binding render after its owner is unmounted and its ID is reused", async () => {
  const state = State<unknown>("current");
  const rendered = await renderDom(dom("div", {}, state), new Idm("unmount-stale-commit"));
  const bindingIds = rendered.oz.keys;
  const oldOwner = new CommitElement(rendered.id!, rendered.ctx);
  elements.set(oldOwner.id, oldOwner);
  await Wizard.RPS(rendered.oz);

  let begin!: () => void;
  const started = new Promise<void>(resolve => { begin = resolve; });
  let finish!: (value: string) => void;
  const deferred = new Promise<string>(resolve => { finish = resolve; });
  const pendingRender = () => { begin(); return deferred; };
  const currentHTML = oldOwner.innerHTML;
  try {
    state.value = pendingRender;
    await started;

    oldOwner.isConnected = false;
    const replacement = new CommitElement(oldOwner.id, currentHTML);
    elements.set(replacement.id, replacement);
    finish("stale detached render");
    await state.flush();

    expect(state.value).toBe(pendingRender);
    expect(oldOwner.innerHTML).toBe(currentHTML);
    expect(oldOwner.writes).toBe(0);
    expect(replacement.innerHTML).toBe(currentHTML);
    expect(replacement.writes).toBe(0);
  } finally {
    Wizard.reset(bindingIds);
  }
});
