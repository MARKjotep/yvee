import { afterEach, beforeEach, expect, it } from "bun:test";

class BindingElement extends EventTarget {
  isConnected = true;
  writes = 0;
  private html = "";
  readonly style = { setProperty: (_name: string, _value: string) => undefined };
  constructor(public id: string) { super(); }
  get innerHTML() { return this.html; }
  set innerHTML(value: string) { this.writes++; this.html = value; }
}

const elements = new Map<string, BindingElement>();
const browserWindow = new EventTarget() as EventTarget & { requestAnimationFrame: (callback: FrameRequestCallback) => number };
browserWindow.requestAnimationFrame = callback => setTimeout(() => callback(Date.now()), 0) as unknown as number;
const browserDocument = new EventTarget() as EventTarget & { getElementById: (id: string) => BindingElement | null };
browserDocument.getElementById = id => elements.get(id) ?? null;
const globalNames = ["Element", "HTMLElement", "window", "document"] as const;
const originalGlobals = new Map(globalNames.map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
const install = () => Object.assign(globalThis, { Element: BindingElement, HTMLElement: BindingElement, window: browserWindow, document: browserDocument });
const restore = () => {
  for (const name of globalNames) {
    const descriptor = originalGlobals.get(name);
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else Reflect.deleteProperty(globalThis, name);
  }
};

install();
const { State } = await import("../../src/core/state/stateful.core");
const { StateLoaded } = await import("../../src/core/state/hook.stateful.core");
const { dom } = await import("../../src/dom/render/node.dom");
const { renderDom } = await import("../../src/dom/render/render.dom");
const { Wizard } = await import("../../src/dom/render/oz.dom");
const { Idm } = await import("../../src/dom/render/idm.dom");
restore();

beforeEach(() => { elements.clear(); install(); });
afterEach(restore);

it("limits writes to changed values and releases bindings when the owning node disconnects", async () => {
  const state = State(0);
  const rendered = await renderDom(dom("span", {}, state), new Idm("binding-seed-42"));
  const bindingIds = rendered.oz.keys;
  for (const id of bindingIds) elements.set(id, new BindingElement(id));
  const owner = elements.get(rendered.id!)!;
  await Wizard.RPS(rendered.oz);
  const initialWrites = owner.writes;
  expect(initialWrites).toBeGreaterThanOrEqual(0);

  let seed = 42;
  for (let index = 0; index < 100; index++) {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
    state.value = seed % 997;
    await state.flush();
    expect(owner).toBe(elements.get(rendered.id!)!);
  }
  const connectedWrites = owner.writes;
  expect(connectedWrites).toBeGreaterThan(initialWrites);
  expect(owner.innerHTML).toContain(String(state.value));

  owner.isConnected = false;
  await Wizard.RPS();
  const afterDisconnect = owner.writes;
  state.value++;
  await state.flush();
  expect(owner.writes).toBe(afterDisconnect);
  Wizard.reset(bindingIds);
});

it("counts DOM writes for equal and targeted changed state updates", async () => {
  const primary = State(0);
  const unrelated = State(10);
  const primaryRendered = await renderDom(dom("span", {}, primary), new Idm("binding-observability-primary"));
  const unrelatedRendered = await renderDom(dom("span", {}, unrelated), new Idm("binding-observability-unrelated"));
  const bindingIds = [...primaryRendered.oz.keys, ...unrelatedRendered.oz.keys];
  for (const id of bindingIds) elements.set(id, new BindingElement(id));
  const primaryOwner = elements.get(primaryRendered.id!)!;
  const unrelatedOwner = elements.get(unrelatedRendered.id!)!;

  try {
    await Wizard.RPS(primaryRendered.oz);
    await Wizard.RPS(unrelatedRendered.oz);
    const beforeEqual = { primary: primaryOwner.writes, unrelated: unrelatedOwner.writes };
    primary.value = 0;
    await Promise.all([primary.flush(), unrelated.flush()]);
    const equalDelta = {
      primary: primaryOwner.writes - beforeEqual.primary,
      unrelated: unrelatedOwner.writes - beforeEqual.unrelated,
    };
    expect(equalDelta).toEqual({ primary: 0, unrelated: 0 });

    const beforeChanged = { primary: primaryOwner.writes, unrelated: unrelatedOwner.writes };
    primary.value = 1;
    await Promise.all([primary.flush(), unrelated.flush()]);
    const changedDelta = {
      primary: primaryOwner.writes - beforeChanged.primary,
      unrelated: unrelatedOwner.writes - beforeChanged.unrelated,
    };
    expect(primaryOwner.innerHTML).toContain("1");
    expect(changedDelta).toEqual({ primary: 1, unrelated: 0 });
    console.log("DOM binding write counters (equal update / targeted changed update):", { equalDelta, changedDelta });
  } finally {
    Wizard.reset(bindingIds);
  }
});

it("commits a DOM binding before the state's loaded callback and flush boundary", async () => {
  const state = State(0);
  const rendered = await renderDom(dom("span", {}, state), new Idm("binding-commit-order"));
  const bindingIds = rendered.oz.keys;
  for (const id of bindingIds) elements.set(id, new BindingElement(id));
  const owner = elements.get(rendered.id!)!;
  await Wizard.RPS(rendered.oz);
  const initialHTML = owner.innerHTML;
  const loadedHTML: string[] = [];
  const stopLoaded = await StateLoaded<[number]>(() => { loadedHTML.push(owner.innerHTML); }, [state]);

  try {
    state.value = 7;
    expect(owner.innerHTML).toBe(initialHTML);
    expect(loadedHTML).toEqual([]);

    await state.flush();
    expect(owner.innerHTML).toContain("7");
    expect(owner.innerHTML).not.toBe(initialHTML);
    expect(loadedHTML).toEqual([owner.innerHTML]);
  } finally {
    stopLoaded();
    Wizard.reset(bindingIds);
  }
});
