import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import type { DOMContext } from "../../src/dom/dom.dom";
import type { EAttr } from "../../src/dom/attr/types.dom";

class LifecycleElement extends EventTarget {
  isConnected = true;
  innerHTML = "";
  readonly style = { setProperty: (_name: string, _value: string) => undefined };
  constructor(public id: string) { super(); }
}

const elements = new Map<string, LifecycleElement>();
const browserWindow = new EventTarget() as EventTarget & { requestAnimationFrame: (callback: FrameRequestCallback) => number };
browserWindow.requestAnimationFrame = callback => setTimeout(() => callback(Date.now()), 0) as unknown as number;
const browserDocument = new EventTarget() as EventTarget & { getElementById: (id: string) => LifecycleElement | null };
browserDocument.getElementById = id => elements.get(id) ?? null;
const globalNames = ["Element", "HTMLElement", "window", "document"] as const;
const originalGlobals = new Map(globalNames.map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
const install = () => Object.assign(globalThis, { Element: LifecycleElement, HTMLElement: LifecycleElement, window: browserWindow, document: browserDocument });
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
  for (const id of ids) elements.set(id, new LifecycleElement(id));
}

describe("nested component lifecycle order", () => {
  it("traces component evaluation, activation, state replacement and removal cleanup", async () => {
    const trace: string[] = [];
    let version = 0;
    const Child = () => {
      const generation = version;
      trace.push(`child:setup:${generation}`);
      return <button on={lifecycleEvents({
        ready(this: HTMLElement) { trace.push(`child:ready:${generation}`); return () => trace.push(`child:ready-cleanup:${generation}`); },
        element(this: HTMLElement) { trace.push(`child:element:${generation}`); return () => trace.push(`child:element-cleanup:${generation}`); },
      })}>child {version}</button>;
    };
    const Parent = (_props: {}, ...children: DOMContext[]) => {
      const generation = version;
      trace.push(`parent:setup:${generation}`);
      return <section on={lifecycleEvents({
        ready(this: HTMLElement) { trace.push(`parent:ready:${generation}`); return () => trace.push(`parent:ready-cleanup:${generation}`); },
        element(this: HTMLElement) { trace.push(`parent:element:${generation}`); return () => trace.push(`parent:element-cleanup:${generation}`); },
      })}>{children}</section>;
    };

    const rendered = await renderDom(<Parent><Child /></Parent>, new Idm("lifecycle-order"));
    mountElements(rendered.oz.keys);
    await Wizard.RPS(rendered.oz);
    const mountTrace = trace.slice();

    version = 1;
    // A fresh render is the renderer's replacement/update boundary. It stages
    // new hooks before the old tree is released by the caller.
    const replacement = await renderDom(<Parent><Child /></Parent>, new Idm("lifecycle-order-next"));
    mountElements(replacement.oz.keys);
    await Wizard.RPS(replacement.oz);
    Wizard.reset(rendered.oz.keys);
    const updateTrace = trace.slice(mountTrace.length);

    for (const element of elements.values()) element.isConnected = false;
    await Wizard.RPS();

    expect(mountTrace).toEqual([
      "child:setup:0", "parent:setup:0", "child:ready:0", "child:element:0", "parent:ready:0", "parent:element:0",
    ]);
    expect(updateTrace).toEqual([
      "child:setup:1", "parent:setup:1", "child:ready:1", "child:element:1", "parent:ready:1", "parent:element:1",
      "child:ready-cleanup:0", "child:element-cleanup:0", "parent:ready-cleanup:0", "parent:element-cleanup:0",
    ]);
    expect(trace.slice(-4)).toEqual([
      "child:ready-cleanup:1", "child:element-cleanup:1", "parent:ready-cleanup:1", "parent:element-cleanup:1",
    ]);
  });

  it("rolls back staged parent resources after a nested child setup failure and recovers", async () => {
    const trace: string[] = [];
    const failure = new Error("child activation failed");
    const BrokenChild = () => <button on={lifecycleEvents({ ready(this: HTMLElement) { trace.push("child:ready"); throw failure; } })}>broken</button>;
    const Parent = (_props: {}, ...children: DOMContext[]) => <section on={lifecycleEvents({
      ready(this: HTMLElement) { trace.push("parent:ready"); return () => trace.push("parent:cleanup"); },
      element(this: HTMLElement) { trace.push("parent:element"); return () => trace.push("parent:element-cleanup"); },
    })}>{children}</section>;

    const broken = await renderDom(<Parent><BrokenChild /></Parent>, new Idm("lifecycle-failed"));
    mountElements(broken.oz.keys);
    await expect(Wizard.RPS(broken.oz)).rejects.toBe(failure);
    expect(trace).toEqual(["child:ready"]);
    expect(trace).not.toContain("parent:ready");

    const Recovered = () => <span on={lifecycleEvents({ ready(this: HTMLElement) { trace.push("replacement:ready"); return () => trace.push("replacement:cleanup"); } })}>ok</span>;
    const replacement = await renderDom(<Recovered />, new Idm("lifecycle-recovered"));
    mountElements(replacement.oz.keys);
    await expect(Wizard.RPS(replacement.oz)).resolves.toBe(Wizard);
    expect(trace).toEqual(["child:ready", "replacement:ready"]);
    Wizard.reset(replacement.oz.keys);
    expect(trace.at(-1)).toBe("replacement:cleanup");
  });
});
