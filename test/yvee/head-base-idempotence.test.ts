import { afterEach, describe, expect, it } from "bun:test";
import type { StagedHeadCleanup } from "../../src/yvee/rendering/head";
import { applyHead } from "../../src/yvee/rendering/head";

/**
 * A managed `<base>` with an unchanged href must survive hydration and route
 * handoff without a DOM removal/re-insertion. WebKit runs the CSP `base-uri`
 * check for every dynamic base insertion (Chromium does not), so a redundant
 * re-insert logs a violation on otherwise unchanged pages. Pin: WebKit
 * 26.x/Safari 26 (2026-12) — see also browser/lifecycle.spec.ts.
 */

class FakeBaseElement {
  readonly tagName = "BASE";
  parent: FakeHead | null = null;
  textContent = "";
  readonly attrs = new Map<string, string>();

  constructor(attrs: Record<string, string> = {}) {
    for (const [key, value] of Object.entries(attrs)) this.attrs.set(key, value);
  }

  get dataset() {
    const self = this;
    return {
      get yv() { return self.getAttribute("data-yv") ?? ""; },
      set yv(value: string) { self.setAttribute("data-yv", value); },
    };
  }

  get isConnected() { return this.parent !== null; }
  getAttribute(name: string) { return this.attrs.get(name) ?? null; }
  setAttribute(name: string, value: string) { this.attrs.set(name, String(value)); }
  removeAttribute(name: string) { this.attrs.delete(name); }
  toggleAttribute(name: string, force?: boolean) {
    if (force === false || (force === undefined && this.attrs.has(name))) this.attrs.delete(name);
    else if (force === true || !this.attrs.has(name)) this.attrs.set(name, "");
  }
  remove() { this.parent?.remove(this); }
}

class FakeHead {
  readonly nodes: FakeBaseElement[] = [];
  insertions = 0;

  querySelectorAll(selector: string) { return selector === "base" ? [...this.nodes] : []; }
  querySelector(selector: string) { return selector === "base" ? this.nodes[0] ?? null : null; }
  append(node: FakeBaseElement) { this.attach(node, null); }
  insertBefore(node: FakeBaseElement, before: FakeBaseElement | null) {
    this.insertions++;
    this.attach(node, before);
  }
  remove(node: FakeBaseElement) {
    const index = this.nodes.indexOf(node);
    if (index >= 0) this.nodes.splice(index, 1);
    node.parent = null;
  }
  private attach(node: FakeBaseElement, before: FakeBaseElement | null) {
    const existing = this.nodes.indexOf(node);
    if (existing >= 0) this.nodes.splice(existing, 1);
    const index = before ? this.nodes.indexOf(before) : -1;
    this.nodes.splice(index < 0 ? this.nodes.length : index, 0, node);
    node.parent = this;
  }
}

const previousDocument = Object.getOwnPropertyDescriptor(globalThis, "document");

function installDocument() {
  const head = new FakeHead();
  let baseCreations = 0;
  const documentMock = {
    URL: "https://example.test/app/",
    baseURI: "https://example.test/app/",
    title: "",
    head,
    createElement(tag: string) {
      if (tag !== "base") throw new Error(`Unexpected element: ${tag}`);
      baseCreations++;
      return new FakeBaseElement();
    },
  };
  Object.defineProperty(globalThis, "document", { configurable: true, value: documentMock });
  return { head, baseCreations: () => baseCreations };
}

function stage(href: string, owner: string, baseScope = "app") {
  return applyHead(
    { base: [{ href }] },
    owner,
    { keepExisting: true, deferTitle: true, baseScope },
  ) as StagedHeadCleanup;
}

afterEach(() => {
  if (previousDocument) Object.defineProperty(globalThis, "document", previousDocument);
  else Reflect.deleteProperty(globalThis, "document");
});

describe("managed base idempotence", () => {
  it("adopts the server-rendered base during hydration instead of re-inserting it", async () => {
    const { head, baseCreations } = installDocument();
    const ssrBase = new FakeBaseElement({ "data-yv": "root", href: "/app/" });
    head.append(ssrBase);

    const hydration = stage("/app/", "app-r0-h1");
    await hydration.ready;

    expect(baseCreations()).toBe(0);
    expect(head.insertions).toBe(0);
    expect(head.nodes).toEqual([ssrBase]);
    expect(ssrBase.getAttribute("data-yv")).toBe("app-r0-h1");

    hydration();
    expect(head.nodes).toEqual([]);
  });

  it("keeps one node across route handoffs with the same href and restores ownership on rollback", async () => {
    const { head } = installDocument();
    const first = stage("/app/", "app-r1-h1");
    await first.ready;
    first.install();
    const base = head.nodes[0]!;
    expect(head.insertions).toBe(1);

    const second = stage("/app/", "app-r2-h2");
    await second.ready;
    second.install();

    expect(head.insertions).toBe(1);
    expect(head.nodes).toEqual([base]);
    expect(base.getAttribute("data-yv")).toBe("app-r2-h2");

    // A rolled-back route releases its claim; the previous owner resumes.
    second();
    expect(head.nodes).toEqual([base]);
    expect(base.getAttribute("data-yv")).toBe("app-r1-h1");

    // Successful retirement of the outgoing head leaves the newer owner.
    const third = stage("/app/", "app-r3-h3");
    await third.ready;
    third.install();
    first();
    expect(head.nodes).toEqual([base]);
    expect(base.getAttribute("data-yv")).toBe("app-r3-h3");

    third();
    expect(head.nodes).toEqual([]);
  });

  it("reconciles only when the href actually differs", async () => {
    const { head, baseCreations } = installDocument();
    const ssrBase = new FakeBaseElement({ "data-yv": "root", href: "/old/" });
    head.append(ssrBase);

    const next = stage("/new/", "app-r1-h1");
    await next.ready;
    next.install();

    expect(baseCreations()).toBe(1);
    expect(head.nodes).toHaveLength(2);
    expect(head.nodes[0]!.getAttribute("href")).toBe("/new/");
    expect(head.nodes[1]).toBe(ssrBase);

    next();
    expect(head.nodes).toEqual([ssrBase]);
  });

  it("does not adopt a nested app's base", async () => {
    const { head } = installDocument();
    const primary = stage("/app/", "primary-r1-h1", "primary");
    await primary.ready;
    primary.install();

    const secondary = stage("/app/", "secondary-r1-h1", "secondary");
    await secondary.ready;
    secondary.install();

    // Same href but a different app: the nested owner gets its own base first.
    expect(head.nodes).toHaveLength(2);
    expect(head.nodes[0]!.getAttribute("data-yv")).toBe("secondary-r1-h1");

    secondary();
    primary();
    expect(head.nodes).toEqual([]);
  });

  it("borrows an authored base without marking or removing it", async () => {
    const { head } = installDocument();
    const authored = new FakeBaseElement({ href: "/app/" });
    head.append(authored);

    const owned = stage("/app/", "app-r1-h1");
    await owned.ready;

    expect(head.insertions).toBe(0);
    expect(head.nodes).toEqual([authored]);
    expect(authored.getAttribute("data-yv")).toBeNull();

    owned();
    expect(head.nodes).toEqual([authored]);
  });
});
