import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { dom, renderDom } from "../../src/dom/dom.dom";
import { State } from "../../src/core/state/stateful.core";
import { Elem } from "../../src/$/element/element.$";

class NativeTestElement extends EventTarget {
  isConnected = true;
  attributes = new Map<string, string>();
  style = {
    values: new Map<string, string>(),
    setProperty(name: string, value: string) {
      if (value) this.values.set(name, value);
      else this.values.delete(name);
    },
  };
  constructor(public id: string) { super(); }
  setAttribute(name: string, value: string) { this.attributes.set(name, value); }
  toggleAttribute(name: string, force?: boolean) {
    if (force) this.attributes.set(name, "");
    else this.attributes.delete(name);
  }
  hasAttribute(name: string) { return this.attributes.has(name); }
  removeAttribute(name: string) { this.attributes.delete(name); }
}

const elements = new Map<string, NativeTestElement>();
const globalNames = ["Element", "HTMLElement", "document", "window"] as const;
let previousGlobals = new Map<string, PropertyDescriptor | undefined>();

beforeEach(() => {
  previousGlobals = new Map(globalNames.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
  Object.assign(globalThis, {
    Element: NativeTestElement,
    HTMLElement: NativeTestElement,
    document: { getElementById: (id: string) => elements.get(id) ?? null },
    window: new EventTarget(),
  });
});

afterEach(() => elements.clear());
afterEach(() => {
  for (const name of globalNames) {
    const descriptor = previousGlobals.get(name);
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else Reflect.deleteProperty(globalThis, name);
  }
});

describe("native attribute grammar", () => {
  it("omits undefined and false boolean attributes but preserves ordinary false values", async () => {
    const rendered = await renderDom(await dom("input", {
      required: true,
      disabled: false,
      checked: undefined,
      title: false,
      contenteditable: true,
      draggable: false,
      spellcheck: true,
      "data-enabled": true,
      "aria-hidden": false,
      value: "draft",
    }, []));

    expect(rendered.ctx).toContain(" required");
    expect(rendered.ctx).not.toContain("disabled");
    expect(rendered.ctx).not.toContain("checked");
    expect(rendered.ctx).toContain('title="false"');
    expect(rendered.ctx).toContain('contenteditable="true"');
    expect(rendered.ctx).toContain('draggable="false"');
    expect(rendered.ctx).toContain('spellcheck="true"');
    expect(rendered.ctx).toContain('data-enabled="true"');
    expect(rendered.ctx).toContain('aria-hidden="false"');
    expect(rendered.ctx).toContain('value="draft"');
  });

  it("updates non-boolean boolean attributes as literal values and clears nullish values", async () => {
    const editable = State(true);
    const title = State("ready");
    const rendered = await renderDom(await dom("div", {
      contenteditable: editable,
      title,
    }, []));
    const element = new NativeTestElement(rendered.id!);
    elements.set(element.id, element);
    await rendered.oz.stage();

    editable.value = false;
    await editable.flush();
    expect(element.attributes.get("contenteditable")).toBe("false");
    editable.value = true;
    await editable.flush();
    expect(element.attributes.get("contenteditable")).toBe("true");
    editable.value = false;
    await editable.flush();
    expect(element.attributes.get("contenteditable")).toBe("false");
    title.value = null as any;
    await title.flush();
    expect(element.attributes.get("title")).toBe("");
    rendered.oz.reset([rendered.id!]);
  });

  it("keeps attr.set attribute-oriented and supports explicit removal", () => {
    const element = new NativeTestElement("attributes");
    new Elem(element as any).attr.set({ disabled: true, title: true, "aria-hidden": false });

    expect(element.attributes.get("disabled")).toBe("");
    expect(element.attributes.get("title")).toBe("true");
    expect(element.attributes.get("aria-hidden")).toBe("false");
    new Elem(element as any).attr.set({ disabled: false });
    expect(element.hasAttribute("disabled")).toBe(false);
    new Elem(element as any).attr.del("title");
    expect(element.hasAttribute("title")).toBe(false);
  });

  it("updates boolean state attributes by adding and removing the native attribute", async () => {
    const disabled = State(false);
    const rendered = await renderDom(await dom("button", { disabled }, ["save"]));
    const element = new NativeTestElement(rendered.id!);
    elements.set(element.id, element);
    await rendered.oz.stage();

    expect(rendered.ctx).not.toContain(" disabled");
    disabled.value = true;
    await disabled.flush();
    expect(element.hasAttribute("disabled")).toBe(true);
    disabled.value = false;
    await disabled.flush();
    expect(element.hasAttribute("disabled")).toBe(false);
    expect(rendered.ctx).toContain("save");
    rendered.oz.reset([rendered.id!]);
  });

  it("clears a stateful style property when its value becomes empty", async () => {
    const color = State("red");
    const rendered = await renderDom(await dom("div", { style: { color } }, []));
    const element = new NativeTestElement(rendered.id!);
    element.style.setProperty("color", "red"); // parsed from rendered.ctx by the browser
    elements.set(element.id, element);
    await rendered.oz.stage();
    expect(rendered.ctx).toContain("style=\"color:red;\"");

    color.value = "";
    await color.flush();
    expect(element.style.values.has("color")).toBe(false);
    rendered.oz.reset([rendered.id!]);
  });

  it("serializes class strings and arrays and preserves style string/object conventions", async () => {
    const rendered = await renderDom(await dom("div", {
      class: ["card", "active"],
      style: { backgroundColor: "red", width: 12, "--accent": "blue" },
    }, []));
    expect(rendered.ctx).toContain('class="card active"');
    expect(rendered.ctx).toContain('style="background-color:red;width:12;--accent:blue;"');

    const styleText = await renderDom(await dom("div", { class: "one two", style: "color: red" }, []));
    expect(styleText.ctx).toContain('class="one two"');
    expect(styleText.ctx).toContain('style="color: red"');
  });

  it("normalizes reactive camelCase style names and updates and clears custom properties", async () => {
    const backgroundColor = State("red");
    const accent = State("blue");
    const rendered = await renderDom(await dom("div", {
      style: { backgroundColor, "--accent": accent },
    }, []));
    const element = new NativeTestElement(rendered.id!);
    element.style.setProperty("background-color", "red");
    element.style.setProperty("--accent", "blue");
    elements.set(element.id, element);
    await rendered.oz.stage();

    backgroundColor.value = "green";
    accent.value = "orange";
    await Promise.all([backgroundColor.flush(), accent.flush()]);
    expect(element.style.values.get("background-color")).toBe("green");
    expect(element.style.values.get("--accent")).toBe("orange");

    backgroundColor.value = "";
    accent.value = "";
    await Promise.all([backgroundColor.flush(), accent.flush()]);
    expect(element.style.values.has("background-color")).toBe(false);
    expect(element.style.values.has("--accent")).toBe(false);
    rendered.oz.reset([rendered.id!]);
  });

  it("emits style properties and SVG/foreignObject tags without changing names", async () => {
    const rendered = await renderDom(await dom("svg", { viewBox: "0 0 10 10" }, [
      await dom("foreignObject", {}, [await dom("input", { type: "text", value: "x" }, [])]),
      await dom("path", { fillRule: "evenodd", style: { strokeWidth: 2, "--accent": "red" } }, []),
    ]));

    expect(rendered.ctx).toContain('<svg viewBox="0 0 10 10">');
    expect(rendered.ctx).toContain("<foreignObject>");
    expect(rendered.ctx).toContain('<input type="text" value="x">');
    expect(rendered.ctx).toContain('fillRule="evenodd"');
    expect(rendered.ctx).toContain('style="stroke-width:2;--accent:red;"');
  });
});
