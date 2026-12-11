import { expect, it } from "bun:test";
import { assignStateForRouteCommit, State } from "@/core/state/stateful.core";
import { createManagedRouteBodyOwner, NestedManagedMountError, prepareManagedRouteBody, processCTXStateful, prepareRouteTargetSet, prepareRouteTargets, registerManagedMountRoot, registerManagedRouteGeneration, RouteBodyPoisonError } from "@/dom/render/ctx.dom";
import { dom } from "@/dom/render/node.dom";
import { renderDom } from "@/dom/render/render.dom";
import { Idm } from "@/dom/render/idm.dom";
import { Ref } from "@/core/ref.core";
import { keyed } from "@/dom/render/keyed.dom";
import { OZ } from "@/dom/render/oz.dom";
import { RendererDeliveryGate } from "@/core/state/renderer-binding.core";

class TestFragment {
  readonly nodeType = 11;
  readonly childNodes: TestNode[] = [];
  get firstChild() { return this.childNodes[0] ?? null; }
  get firstElementChild() { return this.childNodes.find(node => node instanceof TestElement) as TestElement | undefined; }
  append(node: TestNode) { node.parent?.removeChild(node); this.childNodes.push(node); node.parent = this; }
  removeChild(node: TestNode) { const index = this.childNodes.indexOf(node); if (index >= 0) this.childNodes.splice(index, 1); node.parent = undefined; return node; }
}
class TestNode extends EventTarget { parent?: TestFragment | TestElement; }
class TestElement extends TestNode {
  readonly nodeType = 1;
  readonly childNodes: TestNode[] = [];
  isConnected = true;
  html = "";
  readonly attributes = new Map<string, string>();
  descendants: TestElement[] = [];
  readonly htmlDescendants = new Map<string, TestElement[]>();
  failNextHTML = false;
  failNextAppend = false;
  readonly ownerDocument = { activeElement: null as TestElement | null, createDocumentFragment: () => new TestFragment() };
  constructor(readonly id: string) { super(); }
  get parentElement() { return this.parent instanceof TestElement ? this.parent : null; }
  get children() { return this.childNodes.filter(node => node instanceof TestElement) as TestElement[]; }
  get firstChild() { return this.childNodes[0] ?? null; }
  get innerHTML() { return this.html; }
  set innerHTML(value: string) {
    if (this.failNextHTML) { this.failNextHTML = false; throw new Error("write failed"); }
    this.html = value; this.clear();
    const next = this.htmlDescendants.get(value);
    this.descendants = next ?? [];
    for (const descendant of this.descendants) this.append(descendant);
  }
  matches(selector: string) {
    return selector.includes(`[id="${this.id}"]`) ||
      [...this.attributes.keys()].some(name => selector.includes(`[${name}]`)) ||
      [...this.attributes].some(([name, value]) => selector.includes(`[${name}="${value}"]`));
  }
  querySelectorAll(selector: string) {
    const found: TestElement[] = [];
    const visit = (element: TestElement) => {
      if (element.matches(selector)) found.push(element);
      for (const child of element.children) visit(child);
      for (const child of element.descendants) if (!element.children.includes(child)) visit(child);
    };
    for (const child of this.children) visit(child);
    for (const child of this.descendants) if (!this.children.includes(child)) visit(child);
    return found;
  }
  getAttribute(name: string) { return name === "id" ? this.id : this.attributes.get(name) ?? null; }
  setAttribute(name: string, value: string) { this.attributes.set(name, value); }
  contains(node: unknown) {
    if (node === this) return true;
    let parent = (node as { parent?: TestFragment | TestElement }).parent;
    while (parent) { if (parent === this) return true; parent = parent instanceof TestElement ? parent.parent : undefined; }
    return false;
  }
  append(node: TestNode | TestFragment) {
    if (this.failNextAppend) { this.failNextAppend = false; throw new Error("append failed"); }
    if (node instanceof TestFragment) { while (node.firstChild) this.append(node.removeChild(node.firstChild)); return; }
    node.parent?.removeChild(node); this.childNodes.push(node); node.parent = this;
    if (node instanceof TestElement) node.isConnected = this.isConnected;
    if (node instanceof TestElement && !this.descendants.includes(node)) this.descendants.push(node);
  }
  removeChild(node: TestNode) {
    const index = this.childNodes.indexOf(node); if (index >= 0) this.childNodes.splice(index, 1);
    if (node instanceof TestElement) this.descendants = this.descendants.filter(child => child !== node);
    node.parent = undefined;
    if (node instanceof TestElement) node.isConnected = false;
    return node;
  }
  remove() { this.parent?.removeChild(this); }
  insertBefore(node: TestNode, anchor: TestNode | null) {
    node.parent?.removeChild(node);
    const index = anchor ? this.childNodes.indexOf(anchor) : -1;
    if (index < 0) this.childNodes.push(node); else this.childNodes.splice(index, 0, node);
    node.parent = this;
    if (node instanceof TestElement && !this.descendants.includes(node)) this.descendants.push(node);
    return node;
  }
  clear() { while (this.firstChild) this.removeChild(this.firstChild); }
}
class TestRoot extends TestElement {
  constructor(readonly target: TestElement) { super("route-root"); target.parent = this; }
  querySelectorAll(selector: string) { return [...(selector.includes(`[id="${this.target.id}"]`) ? [this.target] : []), ...this.target.querySelectorAll(selector)]; }
  contains(node: unknown) { return node === this.target || this.target.contains(node); }
}

class TestMultiRoot extends TestElement {
  constructor(readonly targets: TestElement[]) { super("multi-route-root"); for (const target of targets) target.parent = this; }
  querySelectorAll(selector: string) {
    const found: TestElement[] = [];
    const visit = (element: TestElement) => {
      if (element.matches(selector)) found.push(element);
      for (const child of element.descendants) visit(child);
    };
    for (const target of this.targets) visit(target);
    return found;
  }
  contains(node: unknown) { return this.targets.some(target => node === target || target.contains(node)); }
}

async function routePlan(state: ReturnType<typeof State>, seed: string) {
  const { oz } = await renderDom(await dom("div", {}, state), Idm.fromId(seed));
  const binding = oz.bindings.find(plan => plan.source === state)!;
  const acquire = (binding.setup as typeof binding.setup & { acquireDescriptor?: () => () => void }).acquireDescriptor!;
  return { binding, oz, release: acquire() };
}

it.each(["adoption", "resume"])("restores the real journal after %s fails on a later candidate", async failure => {
  const state = State("old");
  const { oz } = await renderDom(await dom("div", {}, state, await dom("aside", {}, state)), Idm.fromId("managed-adoption-failure"));
  const bindings = oz.bindings.filter(plan => plan.source === state);
  const releases = bindings.map(binding => (binding.setup as typeof binding.setup & { acquireDescriptor?: () => () => void }).acquireDescriptor!());
  const targets = bindings.map(binding => new TestElement(binding.nodeKey));
  const original = targets.map(target => { const node = new TestNode(); target.append(node); return node; });
  const owner = createManagedRouteBodyOwner(new TestMultiRoot(targets) as never);
  const initial = owner.bindInitial(oz, new AbortController().signal);
  await initial.ready;
  initial.resume();
  const originalBind = OZ.prototype.bindRendererGeneration;
  let adoptions = 0;
  let resumes = 0;
  let retirements = 0;
  OZ.prototype.bindRendererGeneration = function (...args) {
    const generation = originalBind.apply(this, args);
    const adopt = generation.adopt;
    const resume = generation.resume;
    const retire = generation.retire;
    generation.adopt = () => { if (++adoptions === 2 && failure === "adoption") throw new Error("injected failure"); adopt(); };
    generation.resume = () => { if (++resumes === 2 && failure === "resume") throw new Error("injected failure"); resume(); };
    generation.retire = () => { retirements++; retire(); };
    return generation;
  };
  try {
    const prepared = await owner.prepare(state, "new", new AbortController().signal);
    const installed = prepared.install(new AbortController().signal);
    await installed.ready;
    expect(() => installed.finalize()).toThrow("injected failure");
    installed.restore();
    installed.retireCandidate();
    expect(targets.map(target => target.firstChild)).toEqual(original);
    expect(retirements).toBe(2);
    expect(state.value).toBe("old");
  } finally {
    OZ.prototype.bindRendererGeneration = originalBind;
    owner.retire();
    releases.forEach(release => release());
  }
});

it("assigns a committed route value before handing its notification to observers", async () => {
  const state = State("outgoing");
  let observed = state.value;
  state.addEventListener("updated", () => { observed = state.value; });

  const notify = assignStateForRouteCommit(state, "incoming");
  expect(state.value).toBe("incoming");
  expect(observed).toBe("outgoing");
  notify();
  notify();
  await state.flush();
  expect(observed).toBe("incoming");
});

it("does not schedule a notification when route assignment is equal", async () => {
  const state = State("same");
  let calls = 0;
  state.addEventListener("updated", () => calls++);
  assignStateForRouteCommit(state, "same")();
  await state.flush();
  expect(calls).toBe(0);
});

it("does not notify a superseded route assignment, including an equal later emission", async () => {
  const state = State("old", { equals: false });
  const observed: string[] = [];
  state.addEventListener("updated", event => observed.push((event as CustomEvent<string>).detail));
  const notify = assignStateForRouteCommit(state, "candidate");
  state.value = "candidate";
  notify();
  await state.flush();
  expect(observed).toEqual(["candidate"]);
});

it("resolves prepared route targets only inside the captured root", async () => {
  const state = State("old");
  const { oz } = await renderDom(await dom("div", {}, state), Idm.fromId("captured-route-root"));
  const binding = oz.bindings.find(plan => plan.source === state)!;
  const acquire = (binding.setup as typeof binding.setup & { acquireDescriptor?: () => () => void }).acquireDescriptor!;
  const release = acquire();
  const id = binding.nodeKey;
  const target = {
    nodeType: 1,
    id,
    isConnected: true,
    innerHTML: "old",
    matches: (selector: string) => selector.includes(`[id="${id}"]`),
    querySelectorAll: () => [],
    contains: (node: unknown) => node === target,
  };
  const root = {
    nodeType: 1,
    matches: () => false,
    querySelectorAll: () => [target],
    contains: (node: unknown) => node === target,
  };
  const otherRoot = {
    nodeType: 1,
    matches: () => false,
    querySelectorAll: () => [],
    contains: () => false,
  };
  try {
    expect(await prepareRouteTargets(state, "new", otherRoot as never)).toHaveLength(0);
    const prepared = await prepareRouteTargets(state, "new", root as never);
    expect(prepared).toHaveLength(1);
    expect(prepared[0]!.element).toBe(target);
    expect(prepared[0]!.validate()).toBe(true);
  } finally {
    release();
  }
});

it("rejects a prepared route target after its exact element is replaced", async () => {
  const state = State("old");
  const { binding, release } = await routePlan(state, "stale-target-root");
  const target = new TestElement(binding.nodeKey);
  target.innerHTML = "old";
  const replacement = new TestElement(binding.nodeKey);
  replacement.innerHTML = "replacement";
  let current = target;
  const root = {
    nodeType: 1,
    matches: () => false,
    querySelectorAll: (selector: string) => selector.includes(binding.nodeKey) ? [current] : [],
  };
  try {
    const prepared = await prepareRouteTargetSet(state, "new", root as never);
    expect(prepared.validate()).toBe(true);
    current = replacement;
    expect(prepared.validate()).toBe(false);
    expect(() => prepared.install()).toThrow("Prepared route target set is stale.");
    expect(target.innerHTML).toBe("old");
    expect(replacement.innerHTML).toBe("replacement");
    prepared.release();
  } finally { release(); }
});

it("installs a managed body and restores the exact parked child and generation", async () => {
  const state = State("outgoing");
  const { release, binding, oz } = await routePlan(state, "managed-body-root");
  const target = new TestElement(binding.nodeKey);
  const original = new TestNode();
  target.append(original);
  target.html = "outgoing";
  const root = new TestRoot(target);
  const previous = oz.bindRendererGeneration(target as never);
  await previous.ready;
  const releasePrevious = registerManagedRouteGeneration(state, target as never, previous);
  try {
    const prepared = await prepareManagedRouteBody(state, "candidate", root as never);
    const installed = prepared.install(new AbortController().signal);
    await installed.ready;
    state.value = "parked-update";
    await state.flush();
    expect(target.innerHTML).toBe("candidate");
    installed.restore();
    expect(target.firstChild).toBe(original);
    installed.retireCandidate();
    expect(prepared.targets).toHaveLength(0);
    await Promise.resolve();
    await state.flush();
    expect(target.innerHTML).toBe("parked-update");
    installed.restore();
  } finally { previous.retire(); releasePrevious(); release(); }
});

it("unwinds a partial managed install when a later target write throws", async () => {
  const state = State("old");
  const { oz } = await renderDom(await dom("div", {}, state, await dom("aside", {}, state)), Idm.fromId("managed-partial-root"));
  const bindings = oz.bindings.filter(plan => plan.source === state);
  const releases = bindings.map(binding => (binding.setup as typeof binding.setup & { acquireDescriptor?: () => () => void }).acquireDescriptor!());
  const firstTarget = new TestElement(bindings[0]!.nodeKey);
  const secondTarget = new TestElement(bindings[1]!.nodeKey);
  const firstOriginal = new TestNode();
  const secondOriginal = new TestNode();
  firstTarget.append(firstOriginal);
  secondTarget.append(secondOriginal);
  firstTarget.html = "first-old";
  secondTarget.html = "second-old";
  secondTarget.failNextHTML = true;
  const root = {
    nodeType: 1,
    matches: () => false,
    querySelectorAll: (selector: string) => selector.includes(firstTarget.id) ? [firstTarget] : selector.includes(secondTarget.id) ? [secondTarget] : [],
  };
  try {
    const prepared = await prepareManagedRouteBody(state, "new", root as never);
    expect(() => prepared.install(new AbortController().signal)).toThrow("write failed");
    expect(firstTarget.firstChild).toBe(firstOriginal);
    expect(secondTarget.firstChild).toBe(secondOriginal);
  } finally { releases.forEach(release => release()); }
});

it("resumes untouched later targets when the first write fails", async () => {
  const state = State("old");
  const { oz } = await renderDom(await dom("div", {}, state, await dom("aside", {}, state)), Idm.fromId("managed-first-failure"));
  const bindings = oz.bindings.filter(plan => plan.source === state);
  const releases = bindings.map(binding => (binding.setup as typeof binding.setup & { acquireDescriptor?: () => () => void }).acquireDescriptor!());
  const first = new TestElement(bindings[0]!.nodeKey);
  const second = new TestElement(bindings[1]!.nodeKey);
  first.failNextHTML = true;
  let paused = false;
  const previous = { root: { nodes: [] }, ready: Promise.resolve(), preinstalled: [], pause() { paused = true; }, resume() { paused = false; }, retire() {} };
  const unregister = registerManagedRouteGeneration(state, second as never, previous);
  try {
    const prepared = await prepareManagedRouteBody(state, "new", new TestMultiRoot([first, second]) as never);
    expect(() => prepared.install(new AbortController().signal)).toThrow("write failed");
    expect(paused).toBe(false);
  } finally { unregister(); releases.forEach(release => release()); }
});

it("rejects replacing a target that contains a registered live nested mount", async () => {
  const state = State("old");
  const { release, binding } = await routePlan(state, "managed-nested-root");
  const target = new TestElement(binding.nodeKey);
  target.html = "old";
  const nested = new TestElement("nested-mount");
  nested.parent = target;
  const root = new TestRoot(target);
  const unregister = registerManagedMountRoot(nested as never);
  try {
    const prepared = await prepareManagedRouteBody(state, "new", root as never);
    expect(prepared.validate()).toBe(false);
    expect(() => prepared.install(new AbortController().signal)).toThrow(NestedManagedMountError);
    expect(target.innerHTML).toBe("old");
  } finally { unregister(); release(); }
});

it("marks an unrecoverable managed install rollback with the mount poison signal", async () => {
  const state = State("old");
  const { release, binding } = await routePlan(state, "poison-route-root");
  const target = new TestElement(binding.nodeKey);
  target.append(new TestNode());
  target.failNextHTML = true;
  target.failNextAppend = true;
  const root = new TestRoot(target);
  try {
    const prepared = await prepareManagedRouteBody(state, "new", root as never);
    let caught: unknown;
    try { prepared.install(new AbortController().signal); }
    catch (error) { caught = error; }
    expect(caught).toBeInstanceOf(RouteBodyPoisonError);
    expect((caught as RouteBodyPoisonError).poison).toBe(true);
  } finally { release(); }
});

it("activates candidate ordinary state updates only after finalization", async () => {
  const routeState = State("old-route");
  const innerState = State("inner-old");
  const { release, binding } = await routePlan(routeState, "candidate-update-root");
  const candidateValue = await dom("span", { title: innerState }, innerState);
  const candidateMarkup = await renderDom(candidateValue, Idm.fromId(`${binding.nodeKey}-0`));
  const target = new TestElement(binding.nodeKey);
  const innerTarget = new TestElement(candidateMarkup.oz.bindings.find(plan => plan.source === innerState)!.nodeKey);
  target.htmlDescendants.set(candidateMarkup.ctx, [innerTarget]);
  const root = new TestRoot(target);
  try {
    const prepared = await prepareManagedRouteBody(routeState, candidateValue, root as never);
    const attempt = new AbortController();
    const installed = prepared.install(attempt.signal);
    await installed.ready;
    expect(installed.preinstalled.length).toBeGreaterThan(0);
    installed.finalize();
    installed.retirePrevious();
    attempt.abort();
    expect(prepared.targets).toHaveLength(0);
    innerState.value = "inner-next";
    await innerState.flush();
    expect(innerTarget.attributes.get("title")).toBe("inner-next");
    expect(innerTarget.innerHTML).toBe("inner-next");
  } finally { release(); }
});

it("keeps locally resumed managed candidate state closed until publication", async () => {
  const route = State("old");
  const inner = State("initial");
  const { binding, oz, release } = await routePlan(route, "gated-candidate");
  const events: string[] = [];
  const candidate = await dom("span", { title: inner, on: { click() { events.push("node"); }, docclick() { events.push("document"); }, winclick() { events.push("window"); } } }, inner);
  const priorDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
  const priorWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const documentTarget = new EventTarget();
  const windowTarget = new EventTarget();
  Object.defineProperty(globalThis, "document", { configurable: true, value: documentTarget });
  Object.defineProperty(globalThis, "window", { configurable: true, value: windowTarget });
  const markup = await renderDom(candidate, Idm.fromId(`${binding.nodeKey}-0`));
  const target = new TestElement(binding.nodeKey);
  const candidateNode = new TestElement(markup.oz.bindings.find(plan => plan.source === inner)!.nodeKey);
  target.htmlDescendants.set(markup.ctx, [candidateNode]);
  const root = new TestRoot(target);
  const owner = createManagedRouteBodyOwner(root as never);
  const initial = owner.bindInitial(oz, new AbortController().signal);
  await initial.ready; initial.resume();
  const gate = new RendererDeliveryGate();
  try {
    const prepared = await owner.prepare(route, candidate, new AbortController().signal, gate);
    const installation = prepared.install(new AbortController().signal);
    await installation.ready;
    const seal = installation.prepareFinalize!();
    expect(() => installation.prepareFinalize()).toThrow("single use");
    candidateNode.dispatchEvent(new Event("click")); documentTarget.dispatchEvent(new Event("click")); windowTarget.dispatchEvent(new Event("click"));
    expect(events).toEqual([]);
    inner.value = "one"; await inner.flush();
    inner.value = "latest"; await inner.flush();
    expect(candidateNode.attributes.get("title")).toBeUndefined();
    seal(); gate.open(); gate.drain();
    expect(seal).toThrow("no longer available");
    await Promise.resolve(); await inner.flush();
    expect(candidateNode.attributes.get("title")).toBe("latest");
    expect(candidateNode.innerHTML).toBe("latest");
    candidateNode.dispatchEvent(new Event("click")); documentTarget.dispatchEvent(new Event("click")); windowTarget.dispatchEvent(new Event("click"));
    expect(events).toEqual(["node", "document", "window"]);
    installation.retirePrevious();
  } finally {
    owner.retire(); release();
    if (priorDocument) Object.defineProperty(globalThis, "document", priorDocument); else Reflect.deleteProperty(globalThis, "document");
    if (priorWindow) Object.defineProperty(globalThis, "window", priorWindow); else Reflect.deleteProperty(globalThis, "window");
  }
});

it("replaces equal markup with a new binding generation", async () => {
  const outgoingValue = State("same");
  const candidateValue = State("same");
  const route = State(await dom("span", { title: outgoingValue }, outgoingValue));
  const { binding, oz, release } = await routePlan(route, "equal-markup-generation");
  const oldMarkup = await processCTXStateful(route.value, `${binding.nodeKey}-0`);
  const candidateTree = await dom("span", { title: candidateValue }, candidateValue);
  const candidateMarkup = await processCTXStateful(candidateTree, `${binding.nodeKey}-0`);
  expect(candidateMarkup.ctx).toBe(oldMarkup.ctx);

  const nodeId = oldMarkup.ctx.match(/<span[^>]*id="([^"]+)"/)![1]!;
  const title = oldMarkup.ctx.match(/title="([^"]+)"/)![1]!;
  const outgoingNode = new TestElement(nodeId);
  outgoingNode.setAttribute("title", title);
  outgoingNode.innerHTML = "same";
  const target = new TestElement(binding.nodeKey);
  target.htmlDescendants.set(oldMarkup.ctx, [outgoingNode]);
  target.innerHTML = oldMarkup.ctx;
  const root = new TestRoot(target);
  const owner = createManagedRouteBodyOwner(root as never);
  const initial = owner.bindInitial(oz, new AbortController().signal);
  await initial.ready;
  initial.resume();

  try {
    const prepared = await owner.prepare(route, candidateTree, new AbortController().signal);
    const candidateNode = new TestElement(nodeId);
    candidateNode.setAttribute("title", title);
    candidateNode.innerHTML = "same";
    target.htmlDescendants.set(candidateMarkup.ctx, [candidateNode]);
    const installation = prepared.install(new AbortController().signal);
    await installation.ready;
    expect(target.innerHTML).toBe(oldMarkup.ctx);
    expect(target.firstChild).toBe(candidateNode);
    expect(candidateNode).not.toBe(outgoingNode);
    installation.finalize();
    installation.retirePrevious();

    candidateValue.value = "candidate-update";
    await candidateValue.flush();
    expect(candidateNode.innerHTML).toBe("candidate-update");
    expect(candidateNode.attributes.get("title")).toBe("candidate-update");
    outgoingValue.value = "retired-update";
    await outgoingValue.flush();
    expect(candidateNode.innerHTML).toBe("candidate-update");
    expect(candidateNode.attributes.get("title")).toBe("candidate-update");
  } finally { owner.retire(); release(); }
});

it("keeps untouched siblings and containers active through two owner branch replacements", async () => {
  const first = State("first-old");
  const sibling = State("sibling-old");
  const containerState = State("container-old");
  const { oz } = await renderDom(await dom("main", { title: containerState }, first, sibling), Idm.fromId("owner-sibling-root"));
  const bindings = oz.bindings.filter(plan => plan.source === first || plan.source === sibling || plan.source === containerState);
  const firstPlan = bindings.find(plan => plan.source === first)!;
  const siblingPlan = bindings.find(plan => plan.source === sibling)!;
  const containerPlan = bindings.find(plan => plan.source === containerState)!;
  const containerTarget = new TestElement(containerPlan.nodeKey);
  const firstTarget = new TestElement(firstPlan.nodeKey);
  const siblingTarget = new TestElement(siblingPlan.nodeKey);
  firstTarget.parent = containerTarget;
  siblingTarget.parent = containerTarget;
  firstTarget.html = "first-old";
  siblingTarget.html = "sibling-old";
  const root = new TestMultiRoot([containerTarget, firstTarget, siblingTarget]);
  const owner = createManagedRouteBodyOwner(root as never);
  const generation = owner.bindInitial(oz, new AbortController().signal);
  await generation.ready;
  generation.resume();
  try {
    const prepared = await owner.prepare(first, "first-new", new AbortController().signal);
    const installed = prepared.install(new AbortController().signal);
    await installed.ready;
    installed.finalize();
    sibling.value = "sibling-next";
    containerState.value = "container-next";
    await sibling.flush();
    await containerState.flush();
    expect(siblingTarget.innerHTML).toBe("sibling-next");
    installed.retirePrevious();

    const secondPrepared = await owner.prepare(first, "first-final", new AbortController().signal);
    const second = secondPrepared.install(new AbortController().signal);
    await second.ready;
    second.finalize();
    sibling.value = "sibling-final";
    containerState.value = "container-final";
    await sibling.flush();
    await containerState.flush();
    expect(siblingTarget.innerHTML).toBe("sibling-final");
    expect(containerTarget.attributes.get("title")).toBe("container-final");
    second.retirePrevious();
  } finally {
    owner.retire();
  }
});

it("restores the exact parked owner branch and catches its binding up after rollback", async () => {
  const first = State("first-old");
  const sibling = State("sibling-old");
  const { oz } = await renderDom(await dom("main", {}, first, sibling), Idm.fromId("owner-rollback-root"));
  const firstPlan = oz.bindings.find(plan => plan.source === first)!;
  const siblingPlan = oz.bindings.find(plan => plan.source === sibling)!;
  const firstTarget = new TestElement(firstPlan.nodeKey);
  const siblingTarget = new TestElement(siblingPlan.nodeKey);
  const parked = new TestNode();
  firstTarget.append(parked);
  firstTarget.html = "first-old";
  siblingTarget.html = "sibling-old";
  const root = new TestMultiRoot([firstTarget, siblingTarget]);
  const owner = createManagedRouteBodyOwner(root as never);
  const initial = owner.bindInitial(oz, new AbortController().signal);
  await initial.ready;
  initial.resume();
  try {
    const prepared = await owner.prepare(first, "candidate", new AbortController().signal);
    const candidate = prepared.install(new AbortController().signal);
    await candidate.ready;
    first.value = "parked-update";
    await first.flush();
    candidate.restore();
    expect(firstTarget.firstChild).toBe(parked);
    candidate.retireCandidate();
    await Promise.resolve();
    await first.flush();
    expect(firstTarget.innerHTML).toBe("parked-update");
  } finally { owner.retire(); }
});

it("transfers a full route's branches and retires them with the owner", async () => {
  const route = State("route-old");
  const inner = State("inner-old");
  const { oz } = await renderDom(await dom("main", {}, route, route), Idm.fromId("owner-full-route-root"));
  const plans = oz.bindings.filter(plan => plan.source === route && plan.contentTarget);
  expect(plans).toHaveLength(2);
  const targets = plans.map(plan => {
    const target = new TestElement(plan.nodeKey);
    target.html = "route-old";
    return target;
  });
  const root = new TestMultiRoot(targets);
  const owner = createManagedRouteBodyOwner(root as never);
  const initial = owner.bindInitial(oz, new AbortController().signal);
  await initial.ready;
  initial.resume();
  const candidateValue = await dom("div", {}, inner);
  try {
    const prepared = await owner.prepare(route, candidateValue, new AbortController().signal);
    for (const plan of plans) {
      const target = targets.find(element => element.id === plan.nodeKey)!;
      const candidateMarkup = await renderDom(candidateValue, Idm.fromId(`${plan.nodeKey}-0`));
      const innerTarget = new TestElement(candidateMarkup.oz.bindings.find(binding => binding.source === inner && binding.contentTarget)!.nodeKey);
      target.htmlDescendants.set(candidateMarkup.ctx, [innerTarget]);
    }
    const installed = prepared.install(new AbortController().signal);
    await installed.ready;
    installed.finalize();
    installed.retirePrevious();
    const nestedTargets = targets.map(target => target.descendants[0]!);
    const nestedPreparation = await owner.prepare(inner, "inner-replaced", new AbortController().signal);
    const nestedInstallation = nestedPreparation.install(new AbortController().signal);
    await nestedInstallation.ready;
    expect(nestedInstallation.preinstalled.length).toBeGreaterThan(0);
    nestedInstallation.finalize();
    nestedInstallation.retirePrevious();
    expect(nestedTargets.map(target => target.innerHTML)).toEqual(["inner-replaced", "inner-replaced"]);
    inner.value = "inner-next";
    await inner.flush();
    expect(nestedTargets.map(target => target.innerHTML)).toEqual(["inner-next", "inner-next"]);
  } finally {
    owner.retire();
  }
  const afterRetire = targets.map(target => target.descendants[0]?.innerHTML);
  inner.value = "after-retire";
  await inner.flush();
  expect(targets.map(target => target.descendants[0]?.innerHTML)).toEqual(afterRetire);
});

it("restores a prior Ref claim when a candidate branch rolls back", async () => {
  const ref = new Ref<TestElement>();
  const route = State(await dom("button", { ref }, []));
  const { oz } = await renderDom(await dom("main", {}, route), Idm.fromId("owner-ref-root"));
  const routePlan = oz.bindings.find(plan => plan.source === route && plan.contentTarget)!;
  const initialMarkup = await processCTXStateful(route.value, `${routePlan.nodeKey}-0`);
  const initialButtonId = initialMarkup.ctx.match(/<button[^>]*id="([^"]+)"/)![1]!;
  const initialButton = new TestElement(initialButtonId);
  const target = new TestElement(routePlan.nodeKey);
  target.htmlDescendants.set(initialMarkup.ctx, [initialButton]);
  target.innerHTML = initialMarkup.ctx;
  const root = new TestRoot(target);
  const owner = createManagedRouteBodyOwner(root as never);
  const initial = owner.bindInitial(oz, new AbortController().signal);
  await initial.ready;
  initial.resume();
  expect(ref.element).toBe(initialButton);
  try {
    const candidateValue = await dom("button", { ref }, []);
    const prepared = await owner.prepare(route, candidateValue, new AbortController().signal);
    const candidateMarkup = await processCTXStateful(candidateValue, `${routePlan.nodeKey}-0`);
    const candidateButtonId = candidateMarkup.ctx.match(/<button[^>]*id="([^"]+)"/)![1]!;
    const candidateButton = new TestElement(candidateButtonId);
    target.htmlDescendants.set(candidateMarkup.ctx, [candidateButton]);
    const installation = prepared.install(new AbortController().signal);
    await installation.ready;
    expect(ref.element).toBe(candidateButton);
    installation.restore();
    installation.retireCandidate();
    expect(ref.element).toBe(initialButton);
    const userAssigned = new TestElement("user-ref-owner");
    const userPreparation = await owner.prepare(route, candidateValue, new AbortController().signal);
    const userInstallation = userPreparation.install(new AbortController().signal);
    await userInstallation.ready;
    ref.element = userAssigned as never;
    userInstallation.restore();
    userInstallation.retireCandidate();
    expect(ref.element).toBe(userAssigned);
    const independentPreparation = await owner.prepare(route, candidateValue, new AbortController().signal);
    const independentInstallation = independentPreparation.install(new AbortController().signal);
    await independentInstallation.ready;
    const independent = new TestElement("independent-ref-owner");
    const releaseIndependent = ref.claim(independent as never);
    independentInstallation.restore();
    independentInstallation.retireCandidate();
    expect(ref.element).toBe(independent);
    releaseIndependent();
  } finally { owner.retire(); }
  expect(ref.element?.id).toBe("user-ref-owner");
});

it("preserves later user and independent Ref claims during candidate rollback", () => {
  const ref = new Ref<TestElement>();
  const previous = new TestElement("previous");
  const candidate = new TestElement("candidate");
  const independent = new TestElement("independent");
  const retirePrevious = ref.claim(previous as never);
  const retireCandidate = ref.claim(candidate as never);
  ref.element = candidate as never;
  retireCandidate();
  expect(ref.element).toBe(candidate);
  const retireIndependent = ref.claim(independent as never);
  const retireAnotherCandidate = ref.claim(candidate as never);
  const retireLaterOwner = ref.claim(independent as never);
  retireAnotherCandidate();
  expect(ref.element).toBe(independent);
  retirePrevious();
  retireIndependent();
  expect(ref.element).toBe(independent);
  retireLaterOwner();
  expect(ref.element).toBe(candidate);
});

it("keeps same-key branch owners isolated across mount roots", async () => {
  const first = State("first-old");
  const second = State("second-old");
  const firstPlan = await routePlan(first, "same-owner-key");
  const secondPlan = await routePlan(second, "same-owner-key");
  expect(firstPlan.binding.nodeKey).toBe(secondPlan.binding.nodeKey);
  const firstTarget = new TestElement(firstPlan.binding.nodeKey);
  const secondTarget = new TestElement(secondPlan.binding.nodeKey);
  firstTarget.html = "first-old";
  secondTarget.html = "second-old";
  const firstRoot = new TestRoot(firstTarget);
  const secondRoot = new TestRoot(secondTarget);
  const firstOwner = createManagedRouteBodyOwner(firstRoot as never);
  const secondOwner = createManagedRouteBodyOwner(secondRoot as never);
  const firstGeneration = firstOwner.bindInitial(firstPlan.oz, new AbortController().signal);
  const secondGeneration = secondOwner.bindInitial(secondPlan.oz, new AbortController().signal);
  await Promise.all([firstGeneration.ready, secondGeneration.ready]);
  firstGeneration.resume();
  secondGeneration.resume();
  try {
    const prepared = await firstOwner.prepare(first, "first-new", new AbortController().signal);
    const installation = prepared.install(new AbortController().signal);
    await installation.ready;
    installation.finalize();
    installation.retirePrevious();
    second.value = "second-next";
    await second.flush();
    expect(secondTarget.innerHTML).toBe("second-next");
  } finally {
    firstOwner.retire();
    secondOwner.retire();
    firstPlan.release();
    secondPlan.release();
  }
});

it("retains keyed row bindings while their branch is parked and restored", async () => {
  const label = State("row-old");
  const unrelated = State("sweep-before");
  const rows = State([{ id: 1, label }]);
  let cleanups = 0;
  const route = State(await dom("ul", {}, keyed(rows, {
    key: item => item.id,
    render: ({ item }) => dom("li", { on: { ready() { return () => { cleanups++; }; } } }, item.value.label),
  })));
  const { oz } = await renderDom(await dom("main", {}, route, await dom("aside", {}, unrelated)), Idm.fromId("owner-keyed-root"));
  const routePlan = oz.bindings.find(plan => plan.source === route && plan.contentTarget)!;
  const rowPlan = oz.bindings.find(plan => plan.source === label && plan.contentTarget)!;
  const unrelatedPlan = oz.bindings.find(plan => plan.source === unrelated && plan.contentTarget)!;
  const markup = await renderDom(route.value, Idm.fromId(`${routePlan.nodeKey}-0`));
  const listId = markup.ctx.match(/data-yv-keyed="([^"]+)"/)![1]!;
  const rowKey = markup.ctx.match(/data-yv-key="([^"]+)"/)![1]!;
  const rowScope = markup.ctx.match(/data-yv-row="([^"]+)"/)![1]!;
  const list = new TestElement(listId);
  list.setAttribute("data-yv-keyed", listId);
  const row = new TestElement(rowPlan.nodeKey);
  row.setAttribute("data-yv-node", rowPlan.nodeKey);
  row.setAttribute("data-yv-key", rowKey);
  row.setAttribute("data-yv-row", rowScope);
  row.innerHTML = "row-old";
  list.append(row);
  const target = new TestElement(routePlan.nodeKey);
  target.htmlDescendants.set(markup.ctx, [list]);
  target.innerHTML = markup.ctx;
  const sibling = new TestElement(unrelatedPlan.nodeKey);
  sibling.innerHTML = "sweep-before";
  const root = new TestMultiRoot([target, sibling]);
  const owner = createManagedRouteBodyOwner(root as never);
  const initial = owner.bindInitial(oz, new AbortController().signal);
  await initial.ready;
  initial.resume();
  const priorDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: {
      createRange: () => ({
        selectNodeContents() {},
        createContextualFragment(html: string) {
          const match = html.match(/^<([a-z0-9-]+)([^>]*)>([\s\S]*?)<\/[^>]+>/i)!;
          const row = new TestElement(match[2]!.match(/data-yv-node="([^"]+)"/)?.[1] ?? "new-keyed-row");
          for (const [, name, value] of match[2]!.matchAll(/([a-z0-9-]+)="([^"]*)"/gi)) row.setAttribute(name!, value!);
          row.innerHTML = match[3]!;
          const fragment = new TestFragment();
          fragment.append(row);
          return fragment;
        },
      }),
    },
  });
  try {
    const prepared = await owner.prepare(route, "parked-candidate", new AbortController().signal);
    const installation = prepared.install(new AbortController().signal);
    await installation.ready;
    // A live sibling update sweeps while the old list is intentionally parked.
    // It must not retire the paused keyed generation before rollback.
    unrelated.value = "sweep-during-park";
    await unrelated.flush();
    expect(cleanups).toBe(0);
    label.value = "row-parked";
    await label.flush();
    const addedLabel = State("added-old");
    rows.value = [{ id: 2, label: addedLabel }];
    await rows.flush();
    expect(list.children).toEqual([row]);
    expect(cleanups).toBe(0);
    expect(row.innerHTML).toBe("row-old");
    installation.restore();
    expect(target.firstChild).toBe(list);
    installation.retireCandidate();
    await Promise.resolve();
    await rows.flush();
    await label.flush();
    expect(cleanups).toBe(1);
    expect(list.children).toHaveLength(1);
    const addedRow = list.children[0]!;
    const removedValue = row.innerHTML;
    label.value = "row-removed";
    await label.flush();
    expect(row.innerHTML).toBe(removedValue);
    expect(addedRow.innerHTML).toBe("added-old");
    addedLabel.value = "added-next";
    await addedLabel.flush();
    expect(addedRow.innerHTML).toBe("added-next");
    owner.retire();
    expect(cleanups).toBe(2);
    addedLabel.value = "after-owner-retire";
    await addedLabel.flush();
    expect(addedRow.innerHTML).toBe("added-next");
  } finally {
    owner.retire();
    if (priorDocument) Object.defineProperty(globalThis, "document", priorDocument);
    else Reflect.deleteProperty(globalThis, "document");
  }
});

it("acquires candidate ready hooks before finalizing and cleans them at retirement", async () => {
  const route = State("old");
  const { oz } = await renderDom(await dom("main", {}, route), Idm.fromId("candidate-ready-root"));
  const routePlan = oz.bindings.find(plan => plan.source === route && plan.contentTarget)!;
  const target = new TestElement(routePlan.nodeKey);
  const owner = createManagedRouteBodyOwner(new TestRoot(target) as never);
  const initial = owner.bindInitial(oz, new AbortController().signal);
  await initial.ready;
  initial.resume();
  let readyCalls = 0;
  let cleanups = 0;
  let clicks = 0;
  const value = await dom("button", { on: { ready() { readyCalls++; return () => { cleanups++; }; }, click() { clicks++; } } }, "candidate");
  const markup = await processCTXStateful(value, `${routePlan.nodeKey}-0`);
  const id = markup.ctx.match(/<button[^>]*id="([^"]+)"/)![1]!;
  target.htmlDescendants.set(markup.ctx, [new TestElement(id)]);
  try {
    const prepared = await owner.prepare(route, value, new AbortController().signal);
    const installation = prepared.install(new AbortController().signal);
    await installation.ready;
    expect(readyCalls).toBe(1);
    installation.finalize();
    installation.retirePrevious();
    expect(readyCalls).toBe(1);
    const previousButton = target.firstChild!;
    previousButton.dispatchEvent(new Event("click"));
    expect(clicks).toBe(1);
    let failedCalls = 0;
    const failing = await dom("button", { on: { ready() { failedCalls++; throw new Error("candidate ready failed"); } } }, "bad");
    const failingMarkup = await processCTXStateful(failing, `${routePlan.nodeKey}-0`);
    const failingId = failingMarkup.ctx.match(/<button[^>]*id="([^"]+)"/)![1]!;
    target.htmlDescendants.set(failingMarkup.ctx, [new TestElement(failingId)]);
    const second = await owner.prepare(route, failing, new AbortController().signal);
    expect(second.targets).toHaveLength(1);
    const failedInstallation = second.install(new AbortController().signal);
    await expect(failedInstallation.ready).rejects.toThrow("candidate ready failed");
    expect(failedCalls).toBe(1);
    failedInstallation.restore();
    failedInstallation.retireCandidate();
    expect(target.firstChild).toBe(previousButton);
    previousButton.dispatchEvent(new Event("click"));
    expect(clicks).toBe(2);
    expect(cleanups).toBe(0);
  } finally { owner.retire(); }
  expect(cleanups).toBe(1);
});

for (const order of ["settle-before-restore", "restore-before-settle", "repark", "repark-state", "remove", "replace", "retire", "reject", "reject-remove", "reject-retire"] as const) {
  it(`reconciles a parked pending keyed setup: ${order}`, async () => {
    const label = State("initial");
    const rows = State<{ id: number; label: typeof label }[]>([]);
    let calls = 0;
    let cleanups = 0;
    let watchCalls = 0;
    let stateHookSettled = false;
    let resolveHook!: (cleanup: () => void) => void;
    let rejectHook!: (error: Error) => void;
    const pending = new Promise<() => void>((resolve, reject) => { resolveHook = resolve; rejectHook = reject; });
    const route = State(await dom("ul", {}, keyed(rows, {
      key: item => item.id,
      render: ({ item }) => dom("li", { on: order === "repark-state" ? {
        ready() { return () => { cleanups++; }; },
        async state() {
          calls++;
          if (calls === 1) { await pending; stateHookSettled = true; }
          return [() => { watchCalls++; }, [label]];
        },
      } : { ready() {
        calls++;
        return calls === 1 ? pending : () => { cleanups++; };
      } } }, item.value.label),
    })));
    const { oz } = await renderDom(await dom("main", {}, route), Idm.fromId(`pending-${order}`));
    const routeBinding = oz.bindings.find(plan => plan.source === route && plan.contentTarget)!;
    const markup = await renderDom(route.value, Idm.fromId(`${routeBinding.nodeKey}-0`));
    const listId = markup.ctx.match(/data-yv-keyed="([^"]+)"/)![1]!;
    const list = new TestElement(listId);
    list.setAttribute("data-yv-keyed", listId);
    const target = new TestElement(routeBinding.nodeKey);
    target.htmlDescendants.set(markup.ctx, [list]);
    target.innerHTML = markup.ctx;
    const owner = createManagedRouteBodyOwner(new TestRoot(target) as never);
    const initial = owner.bindInitial(oz, new AbortController().signal);
    await initial.ready;
    initial.resume();
    const priorDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
    Object.defineProperty(globalThis, "document", { configurable: true, value: {
      createRange: () => ({ selectNodeContents() {}, createContextualFragment(html: string) {
        const match = html.match(/^<([a-z0-9-]+)([^>]*)>([\s\S]*?)<\/[^>]+>/i)!;
        const element = new TestElement(match[2]!.match(/data-yv-node="([^"]+)"/)?.[1] ?? "new-row");
        for (const [, name, value] of match[2]!.matchAll(/([a-z0-9-]+)="([^"]*)"/gi)) element.setAttribute(name!, value!);
        element.innerHTML = match[3]!;
        const fragment = new TestFragment(); fragment.append(element); return fragment;
      } }),
    } });
    const tickUntil = async (predicate: () => boolean) => {
      for (let n = 0; n < 200 && !predicate(); n++) await Promise.resolve();
      expect(predicate()).toBe(true);
    };
    try {
      rows.value = [{ id: 1, label }];
      const firstFlush = rows.flush();
      await tickUntil(() => calls === 1);
      const row = list.children[0]!;
      const prepared = await owner.prepare(route, "candidate", new AbortController().signal);
      const reparkPreparation = order === "repark" || order === "repark-state" ? await owner.prepare(route, "candidate-again", new AbortController().signal) : undefined;
      const installation = prepared.install(new AbortController().signal);
      if (order === "restore-before-settle" || reparkPreparation) {
        installation.restore(); installation.retireCandidate();
      }
      const repark = reparkPreparation?.install(new AbortController().signal);
      await installation.ready;
      if (repark) {
        if (order === "repark") await firstFlush;
        for (let n = 0; n < 30; n++) await Promise.resolve();
        expect(calls).toBe(1);
        if (order === "repark-state") expect(stateHookSettled).toBe(false);
        resolveHook(() => { cleanups++; });
        if (order === "repark") await tickUntil(() => cleanups === 1);
        else {
          await firstFlush;
          for (let n = 0; n < 30; n++) await Promise.resolve();
          expect(stateHookSettled).toBe(true);
          expect(cleanups).toBe(0);
        }
        expect(calls).toBe(1);
        repark.restore(); repark.retireCandidate();
      }
      if (order === "settle-before-restore") {
        await firstFlush;
        installation.restore(); installation.retireCandidate();
      } else if (order === "retire" || order === "reject-retire") {
        installation.finalize(); installation.retirePrevious();
      } else if (order !== "restore-before-settle" && !repark) {
        installation.restore(); installation.retireCandidate();
        if (order === "remove" || order === "replace" || order === "reject-remove") {
          rows.value = [];
          await rows.flush();
          if (order === "replace") {
            rows.value = [{ id: 1, label }];
            await rows.flush();
            expect(list.children[0]).not.toBe(row);
          }
        }
      }
      if (order.startsWith("reject")) rejectHook(new Error("late rejection"));
      else if (!repark) resolveHook(() => { cleanups++; });
      await firstFlush;
      if (order === "remove" || order === "retire" || order === "replace" || order === "reject-remove" || order === "reject-retire") {
        for (let n = 0; n < 30; n++) await Promise.resolve();
        expect(calls).toBe(order === "replace" ? 2 : 1);
        expect(cleanups).toBe(order.startsWith("reject") ? 0 : 1);
        label.value = "after"; await label.flush();
        expect(row.innerHTML).toBe("initial");
        if (order === "replace") expect(list.children[0]!.innerHTML).toBe("after");
      } else {
        await tickUntil(() => calls === 2);
        for (let n = 0; n < 30; n++) await Promise.resolve();
        label.value = "updated"; await label.flush();
        expect(row.innerHTML).toBe("updated");
        if (order === "repark-state") expect(watchCalls).toBe(1);
        const again = (await owner.prepare(route, "candidate-again", new AbortController().signal)).install(new AbortController().signal);
        await again.ready;
        again.restore(); again.retireCandidate();
        for (let n = 0; n < 30; n++) await Promise.resolve();
        expect(calls).toBe(2);
        owner.retire();
        expect(cleanups).toBe(order === "reject" ? 1 : 2);
        if (order === "repark-state") {
          label.value = "retired"; await label.flush();
          expect(watchCalls).toBe(1);
        }
      }
    } finally {
      owner.retire();
      if (priorDocument) Object.defineProperty(globalThis, "document", priorDocument);
      else Reflect.deleteProperty(globalThis, "document");
    }
  });
}
