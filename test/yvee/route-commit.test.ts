import { expect, it } from "bun:test";
import type { StagedHeadCleanup } from "@/yvee/rendering/head/browser";
import { onRouteFinalized, publishRouteFinalized } from "@/yvee/client/runtime/route-commit";
import { prepareStateForRouteCommit, Stateful } from "@/core/state/stateful.core";
import { YveeClient } from "@/yvee/client/runtime/client";

it("prepares route state without publishing or notifying until the handoff", async () => {
  let comparisons = 0;
  const state = new Stateful("old", { equals: (a, b) => { comparisons++; return a === b; } });
  let updates = 0;
  state.addEventListener("updated", () => updates++);
  const publish = prepareStateForRouteCommit(state, "new");
  expect(comparisons).toBe(1);
  expect(state.value).toBe("old");
  const notify = publish();
  expect(state.value).toBe("new");
  expect(updates).toBe(0);
  publish()();
  notify();
  notify();
  await state.flush();
  await Promise.resolve();
  expect(updates).toBe(1);
  expect(comparisons).toBe(1);
});

class CommitElement extends EventTarget {
  readonly nodeType = 1;
  isConnected = true;
  writes = 0;
  failNextWrite = false;
  parent: CommitElement | undefined;
  childNodes: Node[] = [];
  ownerDocument = browserDocument;
  querySelectorAll(selector: string) { return [...elements.values()].filter(element => element !== this && this.contains(element) && element.matches(selector)) as unknown as Element[]; }
  matches(selector: string) { return selector.includes(`[id="${this.id}"]`) || selector.includes(`[data-yv-node="${this.id}"]`); }
  get firstChild() { return this.childNodes[0] ?? null; }
  constructor(public id: string, private html: string) { super(); }
  get innerHTML() { return this.html; }
  set innerHTML(value: string) {
    this.writes++;
    if (this.failNextWrite) { this.failNextWrite = false; throw new Error("injected install failure"); }
    this.html = value;
  }
  contains(element: CommitElement) {
    for (let current = element.parent; current; current = current.parent) if (current === this) return true;
    return false;
  }
  removeChild(node: Node) { this.childNodes.splice(this.childNodes.indexOf(node), 1); (node as unknown as CommitElement).parent = undefined; return node; }
  appendChild<T extends Node>(node: T) {
    if ((node as unknown as { nodeType?: number }).nodeType === 11) {
      const fragment = node as unknown as { childNodes: Node[] };
      for (const child of [...fragment.childNodes]) this.appendChild(child);
    } else {
      const child = node as unknown as CommitElement;
      child.parent?.removeChild(node);
      child.parent = this;
      this.childNodes.push(node);
    }
    return node;
  }
  append(node: Node) { this.appendChild(node); }
}

const elements = new Map<string, CommitElement>();
const browserDocument = new EventTarget() as EventTarget & { nodeType: number; getElementById(id: string): CommitElement | null; querySelectorAll(selector: string): Element[]; createDocumentFragment(): DocumentFragment };
browserDocument.nodeType = 9;
browserDocument.getElementById = id => elements.get(id) ?? null;
browserDocument.querySelectorAll = selector => [...elements.values()].filter(element => element.matches(selector)) as unknown as Element[];
browserDocument.createDocumentFragment = () => {
  const fragment = {
    nodeType: 11,
    childNodes: [] as Node[],
    get firstChild() { return this.childNodes[0] ?? null; },
    append(node: Node) {
      const child = node as unknown as CommitElement;
      child.parent?.removeChild(node);
      child.parent = undefined;
      this.childNodes.push(node);
    },
    removeChild(node: Node) { this.childNodes.splice(this.childNodes.indexOf(node), 1); return node; },
  };
  return fragment as unknown as DocumentFragment;
};
const names = ["Element", "HTMLElement", "window", "document"] as const;
const originals = new Map(names.map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
const browserWindow = Object.assign(new EventTarget(), { requestAnimationFrame: (callback: FrameRequestCallback) => setTimeout(() => callback(Date.now()), 0) as unknown as number });
const installGlobals = () => Object.assign(globalThis, { Element: CommitElement, HTMLElement: CommitElement, window: browserWindow, document: browserDocument });
const restoreGlobals = () => {
  for (const name of names) {
    const descriptor = originals.get(name);
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else Reflect.deleteProperty(globalThis, name);
  }
};

installGlobals();
const { State } = await import("@/core/state/stateful.core");
const { DOM } = await import("@/dom/render/node.dom");
const { renderDom } = await import("@/dom/render/render.dom");
const { Wizard } = await import("@/dom/render/oz.dom");
const { prepareRouteTargets } = await import("@/dom/render/ctx.dom");
const { RouteView } = await import("@/yvee/client/runtime/view");
const { mountRoot } = await import("@/yvee/client/mount");
restoreGlobals();

it("delivers a stable finalization snapshot despite unsubscribe and a throwing listener", () => {
  const calls: string[] = [];
  let stopSecond = () => {};
  const stopFirst = onRouteFinalized(() => { calls.push("first"); stopSecond(); throw new Error("subscriber failure"); });
  stopSecond = onRouteFinalized(() => { calls.push("second"); });
  try {
    const errors = publishRouteFinalized({ appId: "stable-snapshot", url: {} as never, page: undefined, status: undefined, initial: false });
    expect(calls).toEqual(["first", "second"]);
    expect(errors).toHaveLength(1);
  } finally { stopFirst(); stopSecond(); }
});

it("installs every prepared target before publishing the route state", async () => {
  elements.clear();
  installGlobals();
  const root = State<unknown[]>(["old"]);
  const rendered = await renderDom(new DOM("main", {}, [
    new DOM("article", {}, [root]),
    new DOM("aside", {}, [root]),
  ]));
  const ids = rendered.oz.keys;
  const targets = ids.map(id => new CommitElement(id, rendered.ctx));
  targets.forEach(element => elements.set(element.id, element));
  await Wizard.RPS(rendered.oz);
  const view = new RouteView({ id: "route-commit-test", root, isCurrent: () => true });
  view.remember(root.value, {});
  const removed: string[] = [];
  const head = Object.assign(() => { removed.push("head"); }, {
    ready: Promise.resolve(), cancel() {}, async activate() {},
    install() {}, async bind() {}, finalize() {}, capturePrevious() {}, suspend() {}, resume() {},
  });
  const next = ["new"];

  await view.commit(next, head, 1);

  expect(root.value).toBe(next);
  expect(targets.length).toBe(2);
  expect(targets.map(element => element.innerHTML)).toEqual(["new", "new"]);
  expect(targets.every(element => element.writes === 1)).toBe(true);
  expect(removed).toEqual([]);
  Wizard.reset(ids);
  restoreGlobals();
});

it("does not prepare a descendant route target that its ancestor replacement detaches", async () => {
  elements.clear();
  installGlobals();
  const root = State<unknown[]>(["old"]);
  const rendered = await renderDom(new DOM("article", {}, [
    root,
    new DOM("aside", {}, [root]),
  ]));
  const ids = rendered.oz.keys;
  const targets = ids.map(id => new CommitElement(id, rendered.ctx));
  expect(targets).toHaveLength(2);
  targets[1]!.parent = targets[0];
  targets.forEach(element => elements.set(element.id, element));
  await Wizard.RPS(rendered.oz);

  const prepared = await prepareRouteTargets(root, ["new"]);

  expect(prepared).toHaveLength(1);
  expect(prepared[0]!.element).toBe(targets[0]);
  expect(targets[1]!.writes).toBe(0);
  restoreGlobals();
});

it("reverses a synchronous partial install and leaves head finalization to the caller", async () => {
  elements.clear();
  installGlobals();
  const root = State<unknown[]>(["old"]);
  const rendered = await renderDom(new DOM("main", {}, [
    new DOM("article", {}, [root]),
    new DOM("aside", {}, [root]),
  ]));
  const ids = rendered.oz.keys;
  const targets = ids.map(id => new CommitElement(id, "old"));
  targets.forEach(element => elements.set(element.id, element));
  await Wizard.RPS(rendered.oz);
  targets[1]!.failNextWrite = true;
  const view = new RouteView({ id: "route-commit-rollback", root, isCurrent: () => true });
  view.remember(root.value, {});
  const handoff: string[] = [];
  const outgoing = Object.assign(() => {}, {
    ready: Promise.resolve(), cancel() {}, async activate() {},
    install() {}, async bind() {}, finalize() {}, capturePrevious() {},
    suspend() { handoff.push("suspend"); }, resume() { handoff.push("resume"); },
  }) as StagedHeadCleanup;
  view.active = outgoing;
  let finalized = false;
  const incoming = Object.assign(() => { handoff.push("discard-incoming"); }, {
    ready: Promise.resolve(), cancel() {}, async activate() {},
    install() { handoff.push("install-head"); }, async bind() { handoff.push("bind-head"); },
    finalize() { finalized = true; }, capturePrevious() {}, suspend() {}, resume() {},
  }) as StagedHeadCleanup;

  await expect(view.commit(["new"], incoming, 1)).rejects.toThrow("injected install failure");

  expect(targets.map(element => element.innerHTML)).toEqual(["old", "old"]);
  expect(root.value).toEqual(["old"]);
  expect(view.active).toBe(outgoing);
  expect(handoff).toEqual(["suspend", "install-head", "discard-incoming", "resume"]);
  expect(finalized).toBe(false);
  Wizard.reset(ids);
  restoreGlobals();
});

it("releases initial mount when an authored head bind never settles", async () => {
  elements.clear();
  installGlobals();
  Object.assign(browserDocument, {
    createElement(tag: string) {
      if (tag !== "template") throw new Error(`Unexpected element: ${tag}`);
      let markup = "";
      return { get innerHTML() { return markup; }, set innerHTML(value: string) { markup = value; } };
    },
  });
  const host = new CommitElement("mount-host", "server markup");
  let beginBind!: () => void;
  const bindingStarted = new Promise<void>(resolve => { beginBind = resolve; });
  const controller = new AbortController();
  let discarded = 0;
  const stagedHead = Object.assign(() => { discarded++; }, {
    ready: Promise.resolve(), cancel() {}, async activate() {},
    install() {}, bind() { beginBind(); return new Promise<void>(() => {}); },
    finalize() {}, capturePrevious() {}, suspend() {}, resume() {},
  }) as StagedHeadCleanup;

  const mounting = mountRoot({
    element: host as unknown as HTMLElement,
    id: "mount-host",
    root: State<unknown[]>([]),
    hydrate: false,
    signal: controller.signal,
    stagedHead,
  });
  await bindingStarted;
  controller.abort();
  await expect(mounting).rejects.toThrow("Mount was aborted");

  expect(discarded).toBe(1);
  restoreGlobals();
});

it("binds the initial tree through the mount owner and leaves activation to finalization", async () => {
  elements.clear();
  installGlobals();
  Object.assign(browserDocument, {
    createElement(tag: string) {
      if (tag !== "template") throw new Error(`Unexpected element: ${tag}`);
      let markup = "";
      return { get innerHTML() { return markup; }, set innerHTML(value: string) { markup = value; } };
    },
  });
  const host = new CommitElement("managed-mount-host", "server markup");
  const lifecycle: string[] = [];
  let receivedPlan = false;
  const generation = {
    root: { nodes: [host as unknown as Node] },
    ready: Promise.resolve(),
    preinstalled: [],
    pause() {}, resume() { lifecycle.push("resume"); }, retire() { lifecycle.push("retire"); },
    adopt() { lifecycle.push("adopt"); },
  };
  const owner = {
    root: host,
    bindInitial(plan: unknown, signal: AbortSignal) {
      receivedPlan = Boolean(plan) && !signal.aborted;
      return generation;
    },
    async prepare() { throw new Error("not used"); },
    retire() { lifecycle.push("owner-retire"); },
  };

  const adopted = await mountRoot({
    element: host as unknown as HTMLElement,
    id: "managed-mount-host",
    root: State<unknown[]>([]),
    hydrate: false,
    signal: new AbortController().signal,
    owner: owner as never,
  });

  expect(receivedPlan).toBe(true);
  expect(adopted).toBe(generation);
  expect(lifecycle).toEqual([]);
  adopted?.adopt?.();
  adopted?.resume();
  owner.retire();
  expect(lifecycle).toEqual(["adopt", "resume", "owner-retire"]);
  restoreGlobals();
});

it("restores A before C preparation and ignores late B after C commits", async () => {
  const root = State<unknown[]>(["A"]);
  const events: string[] = [];
  let visible = "A";
  let releaseB!: () => void;
  let installedB!: () => void;
  let preparedC!: (visibleAtPrepare: string) => void;
  const bReady = new Promise<void>(resolve => { releaseB = resolve; });
  const bInstalled = new Promise<void>(resolve => { installedB = resolve; });
  const owner = {
    root: {} as Element,
    bindInitial() { throw new Error("not used"); },
    async prepare(_state: object, value: unknown) {
      const label = (value as string[])[0]!;
      if (label === "C") preparedC(visible);
      return {
        targets: [], validate: () => true,
        install() {
          visible = label;
          if (label === "B") installedB();
          return {
            ready: label === "B" ? bReady : Promise.resolve(),
            preinstalled: [],
            restore() { visible = "A"; events.push(`restore-${label}`); },
            retireCandidate() { events.push(`retire-candidate-${label}`); },
            prepareFinalize() { return () => { events.push(`finalize-${label}`); }; },
            finalize() { events.push(`finalize-${label}`); },
            retirePrevious() { events.push(`retire-previous-${label}`); },
          };
        },
      };
    },
    retire() {},
  };
  const view = new RouteView({ id: "managed-supersession", root, isCurrent: () => true });
  view.setMountRoot(owner.root);
  view.setBodyOwner(owner as never);
  const makeHead = (name: string) => Object.assign(() => events.push(`discard-head-${name}`), {
    ready: Promise.resolve(), cancel() {}, async activate() {},
    install() { events.push(`install-head-${name}`); }, async bind() {},
    finalize() { events.push(`finalize-head-${name}`); }, capturePrevious() {},
    suspend() {}, resume() { events.push(`resume-head-${name}`); },
  }) as StagedHeadCleanup;
  view.active = makeHead("A");
  let publishedB = 0;
  const attemptB = view.commit(["B"], makeHead("B"), 1, () => { publishedB++; });
  await bInstalled;
  expect(visible).toBe("B");
  view.invalidate();
  expect(visible).toBe("A");

  const cSaw = new Promise<string>(resolve => { preparedC = resolve; });
  const headC = makeHead("C");
  const attemptC = view.commit(["C"], headC, 2, () => {
    events.push(`publish-C:${root.value[0]}:${view.active === headC}`);
  });
  expect(await cSaw).toBe("A");
  releaseB();
  await expect(attemptB).rejects.toThrow();
  await attemptC;

  expect(visible).toBe("C");
  expect(root.value).toEqual(["C"]);
  expect(publishedB).toBe(0);
  expect(events).toContain("retire-candidate-B");
  expect(events).toContain("retire-previous-C");
  expect(events).toContain("publish-C:C:true");
  expect(events.indexOf("finalize-C")).toBeLessThan(events.indexOf("publish-C:C:true"));
  expect(events.indexOf("publish-C:C:true")).toBeLessThan(events.indexOf("finalize-head-C"));
});

it("restores the previous pair and publishes no receipt after candidate bind failure", async () => {
  const root = State<unknown[]>(["A"]);
  let visible = "A";
  const owner = {
    root: {} as Element,
    bindInitial() { throw new Error("not used"); },
    async prepare() {
      return {
        targets: [], validate: () => true,
        install() {
          visible = "B";
          return {
            ready: Promise.reject(new Error("candidate bind failed")), preinstalled: [],
            restore() { visible = "A"; }, retireCandidate() {}, prepareFinalize() { return () => {}; }, finalize() {}, retirePrevious() {},
          };
        },
      };
    },
    retire() {},
  };
  const view = new RouteView({ id: "managed-failure", root, isCurrent: () => true });
  view.setMountRoot(owner.root);
  view.setBodyOwner(owner as never);
  let receipts = 0;
  const head = Object.assign(() => {}, {
    ready: Promise.resolve(), cancel() {}, async activate() {},
    install() {}, async bind() {}, finalize() {}, capturePrevious() {}, suspend() {}, resume() {},
  }) as StagedHeadCleanup;

  await expect(view.commit(["B"], head, 1, () => { receipts++; })).rejects.toThrow("candidate bind failed");

  expect(visible).toBe("A");
  expect(root.value).toEqual(["A"]);
  expect(receipts).toBe(0);
});

it("keeps A after C fails even when superseded B settles late", async () => {
  const root = State<unknown[]>(["A"]);
  const events: string[] = [];
  let visible = "A";
  let releaseB!: () => void;
  let rejectC!: (error: Error) => void;
  let installedB!: () => void;
  let preparedC!: () => void;
  const bReady = new Promise<void>(resolve => { releaseB = resolve; });
  const cReady = new Promise<void>((_resolve, reject) => { rejectC = reject; });
  const bInstalled = new Promise<void>(resolve => { installedB = resolve; });
  const cPrepared = new Promise<void>(resolve => { preparedC = resolve; });
  const owner = {
    root: {} as Element,
    bindInitial() { throw new Error("not used"); },
    async prepare(_state: object, value: unknown) {
      const name = (value as string[])[0]!;
      if (name === "C") preparedC();
      return {
        targets: [], validate: () => true,
        install() {
          visible = name;
          if (name === "B") installedB();
          return {
            ready: name === "B" ? bReady : cReady, preinstalled: [],
            restore() { visible = "A"; events.push(`restore-${name}`); },
            retireCandidate() { events.push(`retire-${name}`); },
            prepareFinalize() { return () => {}; }, finalize() {}, retirePrevious() {},
          };
        },
      };
    },
    retire() {},
  };
  const view = new RouteView({ id: "managed-failed-successor", root, isCurrent: () => true });
  view.setMountRoot(owner.root);
  view.setBodyOwner(owner as never);
  const makeHead = () => Object.assign(() => {}, {
    ready: Promise.resolve(), cancel() {}, async activate() {},
    install() {}, async bind() {}, finalize() {}, capturePrevious() {}, suspend() {}, resume() {},
  }) as StagedHeadCleanup;
  let receipts = 0;
  const attemptB = view.commit(["B"], makeHead(), 1, () => { receipts++; });
  await bInstalled;
  view.invalidate();
  const attemptC = view.commit(["C"], makeHead(), 2, () => { receipts++; });
  await cPrepared;
  expect(visible).toBe("C");
  releaseB();
  await expect(attemptB).rejects.toThrow();
  rejectC(new Error("C binding failed"));
  await expect(attemptC).rejects.toThrow("C binding failed");

  expect(visible).toBe("A");
  expect(root.value).toEqual(["A"]);
  expect(receipts).toBe(0);
  expect(events).toContain("retire-C");
});

it("keeps head-only and region commits in the managed slot without publishing route receipts", async () => {
  const root = State<unknown[]>(["layout"]);
  const events: string[] = [];
  let receipts = 0;
  const owner = {
    root: {} as Element,
    bindInitial() { throw new Error("not used"); },
    async prepare(_state: object, _value: unknown) {
      return {
        targets: [], validate: () => true,
        install() {
          events.push("install-empty-body");
          return {
            ready: Promise.resolve(), preinstalled: [], restore() {}, retireCandidate() {},
            prepareFinalize() { return () => { events.push("finalize-empty-body"); }; }, finalize() { events.push("finalize-empty-body"); }, retirePrevious() { events.push("retire-empty-previous"); },
          };
        },
      };
    },
    retire() {},
  };
  const view = new RouteView({ id: "managed-head-only", root, isCurrent: () => true });
  view.setMountRoot(owner.root);
  view.setBodyOwner(owner as never);
  const head = Object.assign(() => events.push("discard-head"), {
    ready: Promise.resolve(), cancel() {}, async activate() {},
    install() { events.push("install-head"); }, async bind() {},
    finalize() { events.push("finalize-head"); }, capturePrevious() {}, suspend() {}, resume() {},
  }) as StagedHeadCleanup;
  const regionContent = State<unknown>("old-content");

  await view.commitRegion(regionContent, "new-region", head, 1, () => true);

  expect(events).toEqual([
    "install-empty-body", "install-head", "finalize-empty-body", "finalize-head", "retire-empty-previous",
  ]);
  expect(receipts).toBe(0);
  expect(regionContent.value).toBe("new-region");
});

it("cleans up a synchronous managed body failure before any candidate publication", async () => {
  const root = State<unknown[]>(["A"]);
  const events: string[] = [];
  let visible = "A";
  const owner = {
    root: {} as Element,
    bindInitial() { throw new Error("not used"); },
    async prepare() {
      return {
        targets: [], validate: () => true,
        install() {
          visible = "partial-B";
          events.push("write-first-journal");
          visible = "A";
          throw new Error("second journal failed");
        },
      };
    },
    retire() {},
  };
  const view = new RouteView({ id: "managed-partial-install", root, isCurrent: () => true });
  view.setMountRoot(owner.root);
  view.setBodyOwner(owner as never);
  const outgoing = Object.assign(() => {}, {
    ready: Promise.resolve(), cancel() {}, async activate() {},
    install() {}, async bind() {}, finalize() {}, capturePrevious() {},
    suspend() { events.push("suspend-head"); }, resume() { events.push("resume-head"); },
  }) as StagedHeadCleanup;
  view.active = outgoing;
  let published = 0;
  const head = Object.assign(() => events.push("discard-head"), {
    ready: Promise.resolve(), cancel() {}, async activate() {},
    install() { events.push("install-head"); }, async bind() {}, finalize() {},
    capturePrevious() {}, suspend() {}, resume() { events.push("resume-head"); },
  }) as StagedHeadCleanup;

  await expect(view.commit(["B"], head, 1, () => { published++; })).rejects.toThrow("second journal failed");

  expect(events).toEqual(["suspend-head", "write-first-journal", "discard-head", "resume-head"]);
  expect(visible).toBe("A");
  expect(root.value).toEqual(["A"]);
  expect(published).toBe(0);
});

it("retires the previous managed body when post-commit reporting and head finalization throw", async () => {
  const root = State<unknown[]>(["A"]);
  const events: string[] = [];
  const reported: unknown[] = [];
  const consoleErrors: unknown[][] = [];
  const finalizeError = new Error("head finalization failed");
  const handlerError = new Error("post-commit error handler failed");
  const previousConsoleError = console.error;
  let previousRetirements = 0;
  let receipts = 0;
  const owner = {
    root: {} as Element,
    bindInitial() { throw new Error("not used"); },
    async prepare() {
      return {
        targets: [], validate: () => true,
        install() {
          return {
            ready: Promise.resolve(), preinstalled: [], restore() {}, retireCandidate() {},
            prepareFinalize() { return () => { events.push("body-finalize"); }; }, finalize() { events.push("body-finalize"); },
            retirePrevious() { previousRetirements++; events.push("retire-previous"); },
          };
        },
      };
    },
    retire() {},
  };
  const view = new RouteView({
    id: "managed-post-commit-error",
    root,
    isCurrent: () => true,
    onAfterCommitError(error) { reported.push(error); throw handlerError; },
  });
  view.setMountRoot(owner.root);
  view.setBodyOwner(owner as never);
  const head = Object.assign(() => {}, {
    ready: Promise.resolve(), cancel() {}, async activate() {}, install() {}, async bind() {},
    finalize() { events.push("head-finalize"); throw finalizeError; },
    capturePrevious() {}, suspend() {}, resume() {},
  }) as StagedHeadCleanup;
  console.error = (...args: unknown[]) => { consoleErrors.push(args); };
  try {
    await view.commit(["B"], head, 1, () => {
      events.push("publish");
      receipts++;
      return () => events.push("publish-handoff");
    });
  } finally { console.error = previousConsoleError; }

  expect(root.value).toEqual(["B"]);
  expect(receipts).toBe(1);
  expect(previousRetirements).toBe(1);
  expect(events).toEqual(["body-finalize", "publish", "publish-handoff", "head-finalize", "retire-previous"]);
  expect(reported).toEqual([finalizeError]);
  expect(consoleErrors).toEqual([["Yvee post-commit error handler failed", handlerError]]);
});

it("does not publish body state when managed finalization fails", async () => {
  const previous = ["A"];
  const root = State<unknown[]>(previous);
  const effects: string[] = [];
  let receipts = 0;
  const owner = {
    root: {} as Element,
    bindInitial() { throw new Error("not used"); },
    async prepare() { return {
      targets: [], validate: () => true,
      install() { return {
        ready: Promise.resolve(), preinstalled: [],
        restore() { effects.push("restore"); },
        retireCandidate() { effects.push("retire candidate"); },
        prepareFinalize() { throw new Error("adoption failed"); }, finalize() { throw new Error("adoption failed"); }, retirePrevious() {},
      }; },
    }; },
    retire() {},
  };
  const view = new RouteView({ id: "managed-adoption-failure", root, isCurrent: () => true });
  view.setMountRoot(owner.root);
  view.setBodyOwner(owner as never);
  const head = Object.assign(() => { effects.push("discard head"); }, {
    ready: Promise.resolve(), cancel() {}, async activate() {}, install() {}, async bind() {},
    finalize() {}, capturePrevious() {}, suspend() {}, resume() {},
  }) as StagedHeadCleanup;
  await expect(view.commit(["B"], head, 1, () => { receipts++; })).rejects.toThrow("adoption failed");
  expect(root.value).toBe(previous);
  expect(receipts).toBe(0);
  expect(effects).toEqual(["restore", "discard head", "retire candidate"]);
});

it("prepares before history acceptance and defers re-entry until publication", async () => {
  const root = State<unknown[]>(["A"]);
  const url = State("/a");
  const effects: string[] = [];
  const owner = {
    root: {} as Element,
    bindInitial() { throw new Error("not used"); },
    async prepare() { return { targets: [], validate: () => true, install() { return {
      ready: Promise.resolve(), preinstalled: [], restore() { effects.push("restore"); },
      retireCandidate() { effects.push("retire candidate"); },
      prepareFinalize() { effects.push("prepare"); return () => { effects.push("seal"); }; },
      finalize() { throw new Error("unexpected finalize"); }, retirePrevious() { effects.push("retire previous"); },
    }; } }; },
    retire() {},
  };
  const view = new RouteView({ id: "accept", root, isCurrent: () => true });
  const runtime = new YveeClient({ id: "publication-client", base: "/", useHistory: false, root, url, onLoading() {}, onError() {}, onUnmount() {}, getHead: () => ({}), getLayout: () => undefined, load: async () => { throw new Error("unused"); } } as never);
  const internal = runtime as unknown as { routeOwner: { currentURL: unknown; activePage: unknown; stopPage: (() => void) | undefined }; currentURL: unknown; activePage: unknown };
  internal.routeOwner.currentURL = "/a";
  internal.routeOwner.activePage = "A";
  const client = internal.routeOwner;
  view.setMountRoot(owner.root); view.setBodyOwner(owner as never);
  const head = Object.assign(() => { effects.push("discard head"); }, {
    ready: Promise.resolve(), cancel() {}, async activate() {}, install() {}, async bind() {},
    finalize() {}, capturePrevious() {}, suspend() {}, resume() {},
  }) as StagedHeadCleanup;
  await view.commit(["B"], head, 1, undefined, () => true, () => {
    effects.push("accept");
    expect(view.deferIntent(() => { effects.push(`reentry:${root.value[0]}:${url.value}`); })).toBe(true);
  }, { urlState: url as never, url: "/b" as never, page: "B", client: { target: client as never, next: { currentURL: "/b" as never, activePage: "B", stopPage: undefined } }, afterCommit: () => { expect(internal.activePage).toBe("B"); expect(internal.currentURL).toBe("/b"); effects.push("publish"); } });
  await Promise.resolve();
  expect(effects).toEqual(["prepare", "accept", "seal", "publish", "retire previous", "reentry:B:/b"]);
  expect(url.value).toBe("/b");
  expect(view.routeSnapshot).toEqual({ url: "/b", page: "B" });
  await expect(view.commit(["C"], head, 2, () => { throw new Error("must not run"); }, () => true, () => {}, { urlState: url as never, url: "/c" as never })).rejects.toThrow("arbitrary publication callback");
  expect(url.value).toBe("/b");
});

it("rejects history acceptance without a managed owner before installation", async () => {
  const root = State<unknown[]>(["A"]);
  const view = new RouteView({ id: "unmanaged-accept", root, isCurrent: () => true });
  let installed = false;
  const head = Object.assign(() => {}, {
    ready: Promise.resolve(), cancel() {}, async activate() {}, install() { installed = true; }, async bind() {},
    finalize() {}, capturePrevious() {}, suspend() {}, resume() {},
  }) as StagedHeadCleanup;
  await expect(view.commit(["B"], head, 1, undefined, () => true, () => {})).rejects.toThrow("requires a managed route");
  expect(installed).toBe(false);
  expect(root.value).toEqual(["A"]);
});

it("restores the old pair and drops the receipt when history acceptance fails", async () => {
  const oldBody = ["A"];
  const root = State<unknown[]>(oldBody);
  const url = State("/a");
  const effects: string[] = [];
  const owner = {
    root: {} as Element,
    bindInitial() { throw new Error("not used"); },
    async prepare() { return { targets: [], validate: () => true, install() { return {
      ready: Promise.resolve(), preinstalled: [], restore() { effects.push("restore body"); },
      retireCandidate() { effects.push("retire candidate"); },
      prepareFinalize() { effects.push("prepare"); return () => { effects.push("seal"); }; },
      finalize() {}, retirePrevious() { effects.push("retire previous"); },
    }; } }; }, retire() {},
  };
  const view = new RouteView({ id: "reject-accept", root, isCurrent: () => true });
  const client = { currentURL: "/a", activePage: "A", stopPage: undefined };
  view.setMountRoot(owner.root); view.setBodyOwner(owner as never);
  view.active = Object.assign(() => {}, { suspend() { effects.push("suspend old head"); }, resume() { effects.push("resume old head"); } }) as never;
  const head = Object.assign(() => { effects.push("discard head"); }, {
    ready: Promise.resolve(), cancel() {}, async activate() {}, install() {}, async bind() {},
    finalize() {}, capturePrevious() {}, suspend() {}, resume() {},
  }) as StagedHeadCleanup;
  await expect(view.commit(["B"], head, 1, undefined, () => true, () => { throw new Error("write canceled"); }, { urlState: url as never, url: "/b" as never, client: { target: client as never, next: { currentURL: "/b" as never, activePage: "B", stopPage: undefined } }, afterCommit: () => { effects.push("receipt"); } })).rejects.toThrow("write canceled");
  expect(root.value).toBe(oldBody);
  expect(client).toEqual({ currentURL: "/a", activePage: "A", stopPage: undefined });
  expect(effects).toEqual(["suspend old head", "prepare", "restore body", "discard head", "resume old head", "retire candidate"]);

  effects.length = 0;
  const badClient = { get currentURL(): never { throw new Error("client preparation failed"); }, activePage: "B", stopPage: undefined };
  await expect(view.commit(["B"], head, 3, undefined, () => true, () => { effects.push("history write"); }, { urlState: url as never, url: "/b" as never, client: { target: client as never, next: badClient as never } })).rejects.toThrow("client preparation failed");
  expect(client).toEqual({ currentURL: "/a", activePage: "A", stopPage: undefined });
  expect(effects).not.toContain("history write");

  effects.length = 0;
  const failingURL = new Stateful("/a", { equals() { throw new Error("URL preparation failed"); } });
  await expect(view.commit(["B"], head, 2, undefined, () => true, () => { effects.push("history write"); }, { urlState: failingURL as never, url: "/b" as never })).rejects.toThrow("URL preparation failed");
  expect(root.value).toBe(oldBody);
  expect(effects).toEqual(["suspend old head", "prepare", "restore body", "discard head", "resume old head", "retire candidate"]);
});
