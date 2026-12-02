import { afterEach, expect, it } from "bun:test";

class TestElement extends EventTarget {
  isConnected = true;
  innerHTML = "";
  readonly style = { setProperty: (_name: string, _value: string) => undefined };

  constructor(public id: string) { super(); }
}

class TrackingTarget extends EventTarget {
  readonly added: { type: string; listener: EventListenerOrEventListenerObject | null }[] = [];
  readonly removed: { type: string; listener: EventListenerOrEventListenerObject | null }[] = [];

  override addEventListener(type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | AddEventListenerOptions) {
    this.added.push({ type, listener });
    super.addEventListener(type, listener, options);
  }

  override removeEventListener(type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | EventListenerOptions) {
    this.removed.push({ type, listener });
    super.removeEventListener(type, listener, options);
  }
}

const mountedElements = new Map<string, TestElement>();
const testWindow = new TrackingTarget() as TrackingTarget & { requestAnimationFrame: (callback: FrameRequestCallback) => number };
testWindow.requestAnimationFrame = (callback) => setTimeout(() => callback(Date.now()), 0) as unknown as number;
const testDocument = new TrackingTarget() as TrackingTarget & {
  getElementById: (id: string) => TestElement | null;
  querySelectorAll: (_selector: string) => TestElement[];
};
testDocument.getElementById = (id) => mountedElements.get(id) ?? null;
testDocument.querySelectorAll = () => [];

const globalNames = ["Element", "HTMLElement", "window", "document"] as const;
const previousGlobals = new Map(globalNames.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
const installTestBrowser = () => Object.assign(globalThis, {
  Element: TestElement,
  HTMLElement: TestElement,
  window: testWindow,
  document: testDocument,
});
const restoreGlobals = () => {
  for (const name of globalNames) {
    const descriptor = previousGlobals.get(name);
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else Reflect.deleteProperty(globalThis, name);
  }
};

installTestBrowser();
const { DisposalScope } = await import("../../src/core/disposal.core");
const { dom, renderDom } = await import("../../src/dom/dom.dom");
restoreGlobals();

afterEach(() => {
  mountedElements.clear();
  restoreGlobals();
  testWindow.added.length = 0;
  testWindow.removed.length = 0;
  testDocument.added.length = 0;
  testDocument.removed.length = 0;
});

it("keeps global listeners owned by each renderer root and disposes user-owned observer cleanup once", async () => {
  installTestBrowser();
  const seen = { firstWindow: 0, secondWindow: 0, firstDocument: 0, secondDocument: 0 };
  const first = await renderDom(dom("div", { on: {
    resize() { seen.firstWindow++; },
    paste() { seen.firstDocument++; },
  } }, []), "listener-owner-first");
  const second = await renderDom(dom("div", { on: {
    resize() { seen.secondWindow++; },
    paste() { seen.secondDocument++; },
  } }, []), "listener-owner-second");
  for (const id of [first.id!, second.id!]) mountedElements.set(id, new TestElement(id));

  const scope = new DisposalScope();
  let disconnects = 0;
  const fakeObserver = { disconnect() { disconnects++; } };
  // This is caller-registered cleanup; Yvee does not install an observer adapter here.
  scope.defer(() => fakeObserver.disconnect());

  try {
    await first.oz.stage();
    await second.oz.stage();

    const windowListeners = testWindow.added.filter(({ type }) => type === "resize").map(({ listener }) => listener);
    const documentListeners = testDocument.added.filter(({ type }) => type === "paste").map(({ listener }) => listener);
    expect(windowListeners).toHaveLength(2);
    expect(documentListeners).toHaveLength(2);
    expect(windowListeners[0]).not.toBe(windowListeners[1]);
    expect(documentListeners[0]).not.toBe(documentListeners[1]);

    testWindow.dispatchEvent(new Event("resize"));
    testDocument.dispatchEvent(new Event("paste"));
    expect(seen).toEqual({ firstWindow: 1, secondWindow: 1, firstDocument: 1, secondDocument: 1 });

    first.oz.reset([first.id!]);
    expect(testWindow.removed).toContainEqual({ type: "resize", listener: windowListeners[0]! });
    expect(testDocument.removed).toContainEqual({ type: "paste", listener: documentListeners[0]! });
    testWindow.dispatchEvent(new Event("resize"));
    testDocument.dispatchEvent(new Event("paste"));
    expect(seen).toEqual({ firstWindow: 1, secondWindow: 2, firstDocument: 1, secondDocument: 2 });

    second.oz.reset([second.id!]);
    expect(testWindow.removed).toContainEqual({ type: "resize", listener: windowListeners[1]! });
    expect(testDocument.removed).toContainEqual({ type: "paste", listener: documentListeners[1]! });
    testWindow.dispatchEvent(new Event("resize"));
    testDocument.dispatchEvent(new Event("paste"));
    expect(seen).toEqual({ firstWindow: 1, secondWindow: 2, firstDocument: 1, secondDocument: 2 });

    expect(scope.signal.aborted).toBe(false);
    scope.dispose();
    scope.dispose();
    expect(scope.signal.aborted).toBe(true);
    expect(disconnects).toBe(1);
  } finally {
    first.oz.reset([first.id!]);
    second.oz.reset([second.id!]);
    if (!scope.disposed) scope.dispose();
    restoreGlobals();
  }
});
