import { afterEach, describe, expect, it } from "bun:test";
import { Page, route, Yvee } from "../../src/yvee";
import { readBootstrapData } from "../../src/yvee/app/browser";
import {
  bindHydrationPass,
  finishHydrationPass,
  startHydrationPass,
  type PageFetchContext,
  type HydrationPass,
} from "../../src/yvee/pages/page";

type Payload = { user: string };

const isPayload = (value: unknown): value is Payload =>
  typeof value === "object" && value !== null && "user" in value
  && typeof value.user === "string";

const previousDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
const previousLocation = Object.getOwnPropertyDescriptor(globalThis, "location");

@route("/ssr-data")
class SsrDataPage extends Page<Payload> {
  static seen: Array<Payload | undefined> = [];

  override body() {
    SsrDataPage.seen.push(this.ssrData<Payload>());
    return `data:${this.data.user}`;
  }
}

@route("/hydrate-data")
class HydrateDataPage extends Page<Payload> {
  static instance: HydrateDataPage | undefined;
  static seen: Array<Payload | undefined> = [];

  constructor() {
    super();
    HydrateDataPage.instance = this;
  }

  override body() {
    HydrateDataPage.seen.push(this.ssrData<Payload>());
    HydrateDataPage.seen.push(this.ssrData<Payload>());
    return `data:${this.data.user}`;
  }
}

class FetchWithHydrationReusePage extends Page<Payload> {
  static requests = 0;

  override fetch(_context: PageFetchContext<Payload>) {
    if (typeof document !== "undefined" && isPayload(this.ssrData<Payload>())) {
      return {};
    }
    FetchWithHydrationReusePage.requests++;
    return { user: "fetched" };
  }
}

function installDocument(payload?: Payload, bodyId = "", owner?: string) {
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: {
      title: "",
      body: { id: "", dataset: {} as Record<string, string | undefined> },
      addEventListener: () => {},
      removeEventListener: () => {},
      getElementById: (id: string) =>
        id === "ssr" && payload
          ? {
              textContent: JSON.stringify(payload),
              getAttribute: (name: string) =>
                name === "data-yvee-owner" ? owner ?? null : null,
            }
          : null,
    },
  });
  document.body.id = bodyId;
  Object.defineProperty(globalThis, "location", {
    configurable: true,
    value: {
      protocol: "http:",
      href: "http://localhost/hydrate-data",
      origin: "http://localhost",
    },
  });
}

function restoreGlobals() {
  if (previousDocument) {
    Object.defineProperty(globalThis, "document", previousDocument);
  } else {
    Reflect.deleteProperty(globalThis, "document");
  }
  if (previousLocation) {
    Object.defineProperty(globalThis, "location", previousLocation);
  } else {
    Reflect.deleteProperty(globalThis, "location");
  }
}

afterEach(restoreGlobals);

describe("malformed browser SSR bootstrap", () => {
  it("logs and ignores malformed or non-object JSON instead of throwing", () => {
    const messages: string[] = [];
    const originalError = console.error;
    console.error = message => { messages.push(String(message)); };

    try {
      for (const textContent of ['{"user":', "[]", "null"]) {
        Object.defineProperty(globalThis, "document", {
          configurable: true,
          value: {
            body: { id: "" },
            getElementById: (id: string) => id === "ssr"
              ? { textContent, getAttribute: (name: string) => name === "data-yvee-owner" ? "app" : null }
              : null,
          },
        });
        expect(readBootstrapData<Payload>("app")).toBeUndefined();
      }
    } finally {
      console.error = originalError;
    }

    expect(messages).toEqual([
      "Could not read Yvee SSR payload.",
      "Could not read Yvee SSR payload.",
      "Could not read Yvee SSR payload.",
    ]);
  });
});

describe("page.ssrData during SSR", () => {
  it("returns the seeded data on every render", async () => {
    SsrDataPage.seen = [];
    const app = new Yvee({ history: false });
    app.register(SsrDataPage);
    const renderer = app.render();

    const first = await renderer({ url: "/ssr-data", data: { user: "ada" } });
    const second = await renderer({ url: "/ssr-data", data: { user: "ada" } });

    expect(first).toContain("ada");
    expect(second).toContain("ada");
    expect(SsrDataPage.seen).toEqual([{ user: "ada" }, { user: "ada" }]);
    expect(typeof document).toBe("undefined");
  });
});

describe("page.ssrData during browser hydration", () => {
  let pass: HydrationPass | undefined;

  afterEach(() => {
    if (pass) finishHydrationPass(pass);
    pass = undefined;
  });

  it("returns the payload once and leaves page.data unchanged", () => {
    installDocument();
    pass = startHydrationPass();

    const page = new HydrateDataPage();
    page.data = { user: "ada" };

    expect(page.ssrData<Payload>()).toEqual({ user: "ada" });
    expect(page.ssrData<Payload>()).toBeUndefined();
    expect(page.data).toEqual({ user: "ada" });
  });

  it("returns undefined for a page constructed outside the hydration window", () => {
    installDocument();
    const early = new HydrateDataPage();
    early.data = { user: "ada" };

    pass = startHydrationPass();
    expect(early.ssrData<Payload>()).toBeUndefined();
  });

  it("returns undefined once the hydration window closes", () => {
    installDocument();
    pass = startHydrationPass();
    const page = new HydrateDataPage();
    page.data = { user: "ada" };

    finishHydrationPass(pass);
    pass = undefined;

    expect(page.ssrData<Payload>()).toBeUndefined();
  });

  it("returns undefined on a page after client-side navigation", () => {
    installDocument();
    pass = startHydrationPass();
    const hydrated = new HydrateDataPage();
    hydrated.data = { user: "ada" };
    expect(hydrated.ssrData<Payload>()).toEqual({ user: "ada" });

    finishHydrationPass(pass);
    pass = undefined;

    // A navigation constructs a fresh page with no SSR payload for this URL.
    const navigated = new HydrateDataPage();
    navigated.data = { user: "grace" };
    expect(navigated.ssrData<Payload>()).toBeUndefined();
    expect(navigated.data).toEqual({ user: "grace" });
  });

  it("opens the hydration window for the initial app.render() in a browser", async () => {
    installDocument({ user: "ada" });
    document.body.id = "app";
    HydrateDataPage.seen = [];
    HydrateDataPage.instance = undefined;

    const app = new Yvee({ id: "app", history: false });
    app.onError = () => {};
    app.register(HydrateDataPage);

    const renderer = app.render();
    // The mount has no real DOM to finish in, but the initial page and its
    // body have already run when the mount settles (successfully or not).
    await renderer.catch(() => {});
    await Promise.resolve();

    expect(HydrateDataPage.seen).toEqual([{ user: "ada" }, undefined]);
    const hydratedPage = HydrateDataPage.instance as HydrateDataPage | undefined;
    expect(hydratedPage?.data).toEqual({ user: "ada" });
    expect(hydratedPage?.ssrData<Payload>()).toBeUndefined();
  });

  it("adopts a marked document-root payload when the default client ID differs", async () => {
    installDocument({ user: "ada" }, "server-root", "server-root");
    HydrateDataPage.seen = [];
    HydrateDataPage.instance = undefined;

    const app = new Yvee({ history: false });
    expect(app.id).not.toBe("server-root");
    app.onError = () => {};
    app.register(HydrateDataPage);

    const renderer = app.render();
    await renderer.catch(() => {});

    expect(app.data).toEqual({ user: "ada" });
    expect(HydrateDataPage.seen[0]).toEqual({ user: "ada" });
  });

  it("does not let an explicitly identified nested root adopt the body payload", async () => {
    installDocument({ user: "ada" }, "server-root", "server-root");
    const app = new Yvee({ id: "nested-root", history: false });
    app.onError = () => {};
    app.register(HydrateDataPage);

    const renderer = app.render();
    await renderer.catch(() => {});

    expect(app.data).toEqual({});
  });

  it("rejects an empty marked owner when the document body has no owner", async () => {
    installDocument({ user: "ada" }, "", "");
    const app = new Yvee({ history: false });
    app.onError = () => {};
    app.register(HydrateDataPage);

    const renderer = app.render();
    await renderer.catch(() => {});

    expect(app.data).toEqual({});
  });

  it("lets a validated seed skip the initial client fetch, then fetches on navigation", async () => {
    installDocument({ user: "ada" });
    const owner = {};
    pass = startHydrationPass(owner);
    FetchWithHydrationReusePage.requests = 0;
    const initial = new FetchWithHydrationReusePage();
    initial.data = { user: "ada" };
    bindHydrationPass(initial, owner);
    const context = {
      url: { path: "/profile", search: "", hash: "", params: new URLSearchParams() },
      params: {},
      data: initial.data,
      signal: new AbortController().signal,
      resources: initial.resources,
    };

    const initialPatch = await initial.fetch(context);
    Object.assign(initial.data, initialPatch);
    expect(FetchWithHydrationReusePage.requests).toBe(0);
    expect(initial.data).toEqual({ user: "ada" });

    finishHydrationPass(pass);
    pass = undefined;
    const navigated = new FetchWithHydrationReusePage();
    navigated.data = { user: "grace" };
    const navigationPatch = await navigated.fetch({ ...context, data: navigated.data });
    Object.assign(navigated.data, navigationPatch);

    expect(FetchWithHydrationReusePage.requests).toBe(1);
    expect(navigated.data).toEqual({ user: "fetched" });

    Object.defineProperty(globalThis, "document", { configurable: true, value: undefined });
    const server = new FetchWithHydrationReusePage();
    await server.fetch({ ...context, data: server.data, resources: server.resources });
    expect(FetchWithHydrationReusePage.requests).toBe(2);
  });
});
