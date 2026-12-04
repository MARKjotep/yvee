import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import type { DOMContext } from "../../src/dom/dom.dom";
import type { EAttr } from "../../src/dom/attr/types.dom";

class StagingElement extends EventTarget {
  isConnected = true;
  innerHTML = "";
  readonly style = { setProperty: (_name: string, _value: string) => undefined };
  constructor(public id: string) { super(); }
}

const elements = new Map<string, StagingElement>();
const browserWindow = new EventTarget() as EventTarget & { requestAnimationFrame: (callback: FrameRequestCallback) => number };
browserWindow.requestAnimationFrame = callback => setTimeout(() => callback(Date.now()), 0) as unknown as number;
const browserDocument = new EventTarget() as EventTarget & { getElementById: (id: string) => StagingElement | null };
browserDocument.getElementById = id => elements.get(id) ?? null;
const globalNames = ["Element", "HTMLElement", "window", "document"] as const;
const originalGlobals = new Map(globalNames.map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
const install = () => Object.assign(globalThis, { Element: StagingElement, HTMLElement: StagingElement, window: browserWindow, document: browserDocument });
const restore = () => {
  for (const name of globalNames) {
    const descriptor = originalGlobals.get(name);
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else Reflect.deleteProperty(globalThis, name);
  }
};
const lifecycleEvents = (events: object) => events as unknown as NonNullable<EAttr["on"]>;

install();
const { renderDom } = await import("../../src/dom/dom.dom");
const { Wizard } = await import("../../src/dom/render/oz.dom");
const { Idm } = await import("../../src/dom/render/idm.dom");
restore();

beforeEach(() => { elements.clear(); install(); });
afterEach(() => { Wizard.reset([...elements.keys()]); restore(); });

function mountElements(ids: string[]) {
  for (const id of ids) elements.set(id, new StagingElement(id));
}

describe("partial DOM staging cleanup", () => {
  it("rolls back an earlier child's acquired cleanup exactly once and skips parent activation", async () => {
    const trace: string[] = [];
    const failure = new Error("later child activation failed");
    const FirstChild = () => <button on={lifecycleEvents({
      ready(this: HTMLElement) { trace.push("first:ready"); return () => trace.push("first:cleanup"); },
    })}>first</button>;
    const FailingChild = () => <button on={lifecycleEvents({
      ready(this: HTMLElement) { trace.push("failing:ready"); throw failure; },
    })}>failing</button>;
    const Parent = (_props: {}, ...children: DOMContext[]) => <section on={lifecycleEvents({
      ready(this: HTMLElement) { trace.push("parent:ready"); return () => trace.push("parent:cleanup"); },
    })}>{children}</section>;

    const rendered = await renderDom(<Parent><FirstChild /><FailingChild /></Parent>, new Idm("partial-stage"));
    mountElements(rendered.oz.keys);

    await expect(Wizard.RPS(rendered.oz)).rejects.toBe(failure);
    expect(trace).toEqual(["first:ready", "failing:ready", "first:cleanup"]);

    Wizard.reset(rendered.oz.keys);
    expect(trace.filter(event => event === "first:cleanup")).toHaveLength(1);
    expect(trace).not.toContain("parent:ready");
  });

  it("attempts every acquired cleanup when rollback cleanup throws and retains both causes", async () => {
    const trace: string[] = [];
    const stagingFailure = new Error("later child activation failed");
    const cleanupFailure = new Error("first child's cleanup failed");
    const FirstChild = () => <button on={lifecycleEvents({
      ready(this: HTMLElement) { trace.push("first:ready"); return () => { trace.push("first:cleanup"); throw cleanupFailure; }; },
      element(this: HTMLElement) { trace.push("first:element"); return () => trace.push("first:element-cleanup"); },
    })}>first</button>;
    const FailingChild = () => <button on={lifecycleEvents({
      ready(this: HTMLElement) { trace.push("failing:ready"); throw stagingFailure; },
    })}>failing</button>;
    const Parent = (_props: {}, ...children: DOMContext[]) => <section on={lifecycleEvents({
      ready(this: HTMLElement) { trace.push("parent:ready"); return () => trace.push("parent:cleanup"); },
    })}>{children}</section>;

    const rendered = await renderDom(<Parent><FirstChild /><FailingChild /></Parent>, new Idm("partial-stage-errors"));
    mountElements(rendered.oz.keys);

    let rejection: unknown;
    try { await Wizard.RPS(rendered.oz); } catch (error) { rejection = error; }
    expect(rejection).toBeInstanceOf(AggregateError);
    const aggregate = rejection as AggregateError;
    expect(aggregate.errors[0]).toBe(stagingFailure);
    expect(aggregate.errors[1]).toBeInstanceOf(AggregateError);
    expect((aggregate.errors[1] as AggregateError).errors).toContain(cleanupFailure);
    expect(trace).toEqual([
      "first:ready", "first:element", "failing:ready", "first:cleanup", "first:element-cleanup",
    ]);
    expect(trace).not.toContain("parent:ready");
  });
});
