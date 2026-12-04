import { afterEach, describe, expect, it } from "bun:test";
import { Page, type RegionModule } from "../../src/yvee/pages/page";
import { preloadRegion } from "../../src/yvee/client/regions";

type FakeLink = {
  rel: string;
  as: string;
  href: string;
  integrity: string;
  crossOrigin: string;
  referrerPolicy: string;
  nonce: string;
  removed: boolean;
  addEventListener(type: string, listener: () => void): void;
  remove(): void;
  fire(type: string): void;
};

class FakeDocument {
  baseURI = "https://app.test/nested/";
  links: FakeLink[] = [];
  head = { append: (link: FakeLink) => { this.links.push(link); } };
  createElement(_tag: string): FakeLink {
    const listeners = new Map<string, () => void>();
    let element!: FakeLink;
    element = {
      rel: "", as: "", href: "", integrity: "", crossOrigin: "", referrerPolicy: "", nonce: "", removed: false,
      addEventListener: (type, listener) => { listeners.set(type, listener); },
      remove: () => { this.links = this.links.filter(link => link !== element); element.removed = true; },
      fire: type => listeners.get(type)?.(),
    };
    return element;
  }
}

const previousDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
function installDocument(document: FakeDocument) {
  Object.defineProperty(globalThis, "document", { configurable: true, value: document });
}

afterEach(() => {
  if (previousDocument) Object.defineProperty(globalThis, "document", previousDocument);
  else Reflect.deleteProperty(globalThis, "document");
});

function pageWith(loader: () => Promise<RegionModule>) {
  const page = new Page();
  page.regions = { analytics: loader };
  return page;
}

async function waitFor(condition: () => boolean) {
  for (let i = 0; i < 20 && !condition(); i++) await Promise.resolve();
}

describe("experimental region preload", () => {
  it("reuses the page module promise and preloads only bounded static stylesheet URLs", async () => {
    const document = new FakeDocument();
    installDocument(document);
    let loads = 0;
    let functionHeadCalls = 0;
    const page = pageWith(async () => {
      loads++;
      return {
        default: () => "Analytics",
        head: ({ page }) => { functionHeadCalls++; return { title: page.path }; },
      };
    });
    await preloadRegion(page, "analytics");
    expect(loads).toBe(1);
    expect(functionHeadCalls).toBe(0);
    expect(document.links).toHaveLength(0);
  });

  it("resolves relative stylesheet URLs against the region head base", async () => {
    const document = new FakeDocument();
    installDocument(document);
    const page = pageWith(async () => ({
      default: () => undefined,
      head: { base: [{ href: "/account/" }], css: "./theme.css" },
    }));
    const pending = preloadRegion(page, "analytics");
    await waitFor(() => document.links.length === 1);
    expect(document.links[0]!.href).toBe("https://app.test/account/theme.css");
    document.links[0]!.fire("load");
    await pending;
  });

  it("deduplicates CSS and stylesheet links and caps hints at sixteen", async () => {
    const document = new FakeDocument();
    installDocument(document);
    const page = pageWith(async () => ({
      default: () => undefined,
      head: {
        css: ["/styles/a.css", "/styles/a.css", ...Array.from({ length: 20 }, (_, i) => `/styles/${i}.css`)],
        link: [
          { rel: "stylesheet", href: "/styles/a.css", integrity: "sha256-a", crossorigin: "anonymous", referrerpolicy: "no-referrer", nonce: "n" },
          { rel: "icon", href: "/icon.svg" },
        ],
      },
    }));
    const pending = preloadRegion(page, "analytics", { maxStyles: 99 });
    // The helper starts styles sequentially, allowing abort to prevent later
    // work and keeping the per-call limit observable.
    for (let i = 0; i < 16; i++) {
      await waitFor(() => document.links.length > i);
      expect(document.links).toHaveLength(i + 1);
      if (i === 0) expect(document.links[0]).toMatchObject({ rel: "preload", as: "style", href: "https://app.test/styles/a.css" });
      document.links[i]!.fire("load");
    }
    await pending;
    expect(document.links).toHaveLength(16);
  });

  it("coalesces concurrent calls for the same module and stylesheet hint", async () => {
    const document = new FakeDocument();
    installDocument(document);
    let loads = 0;
    const page = pageWith(async () => {
      loads++;
      return { default: () => undefined, head: { css: "/shared.css" } };
    });
    const first = preloadRegion(page, "analytics");
    const second = preloadRegion(page, "analytics");
    await waitFor(() => document.links.length === 1);
    expect(loads).toBe(1);
    expect(document.links).toHaveLength(1);
    document.links[0]!.fire("load");
    await Promise.all([first, second]);
  });

  it("rejects promptly on abort while a stylesheet is pending and starts no later hint", async () => {
    const document = new FakeDocument();
    installDocument(document);
    const page = pageWith(async () => ({
      default: () => undefined,
      head: { css: ["/one.css", "/two.css"] },
    }));
    const controller = new AbortController();
    const pending = preloadRegion(page, "analytics", { signal: controller.signal });
    await waitFor(() => document.links.length > 0);
    expect(document.links).toHaveLength(1);
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    document.links[0]!.fire("load");
    await Promise.resolve();
    expect(document.links).toHaveLength(1);
  });

  it("rejects before loading when already aborted and rejects unknown regions", async () => {
    let loads = 0;
    const page = pageWith(async () => { loads++; return { default: () => undefined }; });
    const controller = new AbortController();
    controller.abort();
    await expect(preloadRegion(page, "analytics", { signal: controller.signal })).rejects.toMatchObject({ name: "AbortError" });
    await expect(preloadRegion(page, "missing")).rejects.toThrow("check that id in Page.regions");
    expect(loads).toBe(0);
  });

  it("evicts failed module imports so a later preload can retry", async () => {
    let loads = 0;
    const page = pageWith(async () => {
      loads++;
      if (loads === 1) throw new Error("temporary import failure");
      return { default: () => undefined };
    });
    await expect(preloadRegion(page, "analytics")).rejects.toThrow("Failed to preload Yvee region");
    await preloadRegion(page, "analytics");
    expect(loads).toBe(2);
  });

  it("removes failed stylesheet hints so a retry creates a fresh hint", async () => {
    const document = new FakeDocument();
    installDocument(document);
    const page = pageWith(async () => ({ default: () => undefined, head: { css: "/broken.css" } }));
    const failed = preloadRegion(page, "analytics");
    await waitFor(() => document.links.length > 0);
    const first = document.links[0]!;
    first.fire("error");
    await expect(failed).rejects.toThrow("Failed to preload styles");
    expect(first.removed).toBe(true);
    const retried = preloadRegion(page, "analytics");
    await waitFor(() => document.links.length > 0);
    expect(document.links).toHaveLength(1);
    document.links[0]!.fire("load");
    await retried;
  });
});
