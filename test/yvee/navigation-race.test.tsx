import { describe, expect, it } from "bun:test";
import { Page } from "../../src/yvee/pages/page";
import { loadPage } from "../../src/yvee/client/load-page";
import { toURL } from "../../src/yvee/routing/path";
import { RouteBook } from "../../src/yvee/routing/routes";

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

class StalePage extends Page {
  override body() {
    return "stale B";
  }
}

class CurrentPage extends Page {
  override body() {
    return "current C";
  }
}

describe("navigation load races", () => {
  it("keeps an aborted delayed guard rejection stale while the newer page is ready", async () => {
    const routes = new RouteBook();
    routes.add("/b", StalePage);
    routes.add("/c", CurrentPage);

    const guardStarted = deferred<void>();
    const delayedGuard = deferred<void>();
    let stalePage: Page | undefined;
    const staleReason = new Error("B navigation superseded by C");
    const staleController = new AbortController();

    const staleLoad = loadPage({
      app: {},
      routes,
      globalGuards: [async ({ page }) => {
        stalePage = page as Page;
        guardStarted.resolve();
        await delayedGuard.promise;
      }],
      errors: new Map(),
      url: toURL("/b"),
      data: {},
      signal: staleController.signal,
    });

    await guardStarted.promise;
    staleController.abort(staleReason);

    const currentController = new AbortController();
    const currentLoad = await loadPage({
      app: {},
      routes,
      globalGuards: [],
      errors: new Map(),
      url: toURL("/c"),
      data: {},
      signal: currentController.signal,
    });

    expect(currentLoad.kind).toBe("ready");
    if (currentLoad.kind !== "ready") throw new Error("C did not load");
    expect(currentLoad.body).toEqual(["current C"]);
    expect(currentLoad.page?.resources.disposed).toBe(false);

    delayedGuard.reject(new Error("late B guard failure"));

    await expect(staleLoad).rejects.toBe(staleReason);
    expect(stalePage?.resources.disposed).toBe(true);

    currentLoad.dispose?.();
  });

  it("does not apply a late fetch result after its page load is aborted", async () => {
    const routes = new RouteBook();
    const fetched = deferred<Partial<Record<string, unknown>>>();
    const fetchStarted = deferred<AbortSignal>();
    let stalePage: Page | undefined;
    let bodyCalled = false;

    class FetchPage extends Page {
      constructor() {
        super();
        stalePage = this;
      }

      override fetch({ signal }: { signal: AbortSignal }) {
        fetchStarted.resolve(signal);
        return fetched.promise;
      }

      override body() {
        bodyCalled = true;
        return "stale fetch page";
      }
    }

    routes.add("/fetch", FetchPage);
    const controller = new AbortController();
    const reason = new Error("fetch navigation superseded");
    const load = loadPage({
      app: {},
      routes,
      globalGuards: [],
      errors: new Map(),
      url: toURL("/fetch"),
      data: {},
      signal: controller.signal,
    });

    const fetchSignal = await fetchStarted.promise;
    expect(fetchSignal).toBe(stalePage?.resources.signal);
    controller.abort(reason);
    expect(fetchSignal.aborted).toBe(true);
    expect(stalePage?.resources.disposed).toBe(true);

    fetched.resolve({ lateValue: "must not be applied" });
    await expect(load).rejects.toBe(reason);

    expect(bodyCalled).toBe(false);
    expect(stalePage?.data).not.toHaveProperty("lateValue");
  });

  it("rejects an initial region load aborted while its module is pending", async () => {
    const routes = new RouteBook();
    const moduleStarted = deferred<void>();
    const pendingModule = deferred<{
      default: () => string;
    }>();
    const controller = new AbortController();
    const reason = new Error("region navigation superseded");
    let stalePage: Page | undefined;
    let pageCleanupRan = false;
    let regionRendered = false;
    let bodyCalled = false;

    class RegionPage extends Page {
      override regionParam = "tab";
      override regions = {
        overview: () => {
          moduleStarted.resolve();
          return pendingModule.promise;
        },
      };

      constructor() {
        super();
        stalePage = this;
        this.resources.defer(() => { pageCleanupRan = true; });
      }

      override body() {
        bodyCalled = true;
        return this.regionContent;
      }
    }

    routes.add("/region", RegionPage);
    const load = loadPage({
      app: {},
      routes,
      globalGuards: [],
      errors: new Map(),
      url: toURL("/region"),
      data: {},
      signal: controller.signal,
    });

    await moduleStarted.promise;
    controller.abort(reason);
    expect(stalePage?.resources.disposed).toBe(true);
    expect(pageCleanupRan).toBe(true);

    pendingModule.resolve({
      default: () => {
        regionRendered = true;
        return "late region";
      },
    });

    await expect(load).rejects.toBe(reason);
    expect(regionRendered).toBe(false);
    expect(bodyCalled).toBe(false);
    expect(stalePage?.resources.disposed).toBe(true);
  });

  it("rejects an initial region load aborted while its head is pending", async () => {
    const routes = new RouteBook();
    const headStarted = deferred<void>();
    const pendingHead = deferred<{ title: string }>();
    const controller = new AbortController();
    const reason = new Error("region head navigation superseded");
    let stalePage: Page | undefined;
    let bodyCalled = false;

    class RegionHeadPage extends Page {
      override regionParam = "tab";
      override regions = {
        overview: async () => ({
          default: () => "region content",
            head: async () => {
              headStarted.resolve();
              return await pendingHead.promise;
            },
        }),
      };

      constructor() {
        super();
        stalePage = this;
      }

      override body() {
        bodyCalled = true;
        return this.regionContent;
      }
    }

    routes.add("/region-head", RegionHeadPage);
    const load = loadPage({
      app: {},
      routes,
      globalGuards: [],
      errors: new Map(),
      url: toURL("/region-head"),
      data: {},
      signal: controller.signal,
    });

    await headStarted.promise;
    controller.abort(reason);
    expect(stalePage?.resources.disposed).toBe(true);

    pendingHead.resolve({ title: "late region title" });
    await expect(load).rejects.toBe(reason);
    expect(bodyCalled).toBe(false);
    expect(stalePage?.resources.disposed).toBe(true);
  });
});
