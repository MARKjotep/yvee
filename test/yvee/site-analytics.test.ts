import { describe, expect, test } from "bun:test";
import { createAnalyticsSink, type CommittedRouteReceipt, type SiteAnalyticsEvent } from "../../src/yvee/analytics";
import { loadPage } from "../../src/yvee/client/load-page";
import { Page } from "../../src/yvee/pages/page";
import { RouteBook } from "../../src/yvee/routing/routes";
import { toURL } from "../../src/yvee/routing/path";

const receipt = (
  pathname: string,
  routePattern: string | undefined,
  source: CommittedRouteReceipt["source"] = "navigation",
  commitMs = 12.5,
): CommittedRouteReceipt => ({ pathname, ...(routePattern === undefined ? {} : { routePattern }), source, commitMs });

const settleDelivery = async () => {
  await Promise.resolve();
  await Promise.resolve();
};

describe("site analytics receipt consumer", () => {
  test("is disabled until registration and reads the current app callback at receipt time", async () => {
    const events: SiteAnalyticsEvent[] = [];
    let current: ((event: SiteAnalyticsEvent) => void) | undefined;
    const sink = createAnalyticsSink(() => current);
    sink(receipt("/first", "/first", "mount"));
    current = event => events.push(event);
    sink(receipt("/second", "/second"));
    await settleDelivery();

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ name: "page_view", routePattern: "/second", pathname: "/second", previousRoute: { routePattern: "/first", pathname: "/first" }, source: "navigation", commitMs: 12.5 });
  });

  test("replacement, app isolation and mount reset keep receiver and history local", async () => {
    const first: SiteAnalyticsEvent[] = [];
    const replacement: SiteAnalyticsEvent[] = [];
    const otherApp: SiteAnalyticsEvent[] = [];
    let callback: ((event: SiteAnalyticsEvent) => void) | undefined = event => first.push(event);
    const firstMount = createAnalyticsSink(() => callback);
    const secondMount = createAnalyticsSink(() => event => otherApp.push(event));

    firstMount(receipt("/a", "/:slug", "mount", 0));
    callback = event => replacement.push(event);
    firstMount(receipt("/b", "/:slug"));
    firstMount(receipt("/b", "/:slug"));
    firstMount(receipt("/c", "/:slug", "history", 31));
    const remounted = createAnalyticsSink(() => callback);
    remounted(receipt("/c", "/:slug", "mount", 2));
    secondMount(receipt("/c", "/:slug", "mount", 2));
    await settleDelivery();

    expect(first.map(event => event.routePattern)).toEqual(["/:slug"]);
    expect(replacement.map(event => event.routePattern)).toEqual(["/:slug", "/:slug", "/:slug"]);
    expect(replacement[1]?.previousRoute).toEqual({ routePattern: "/:slug", pathname: "/b" });
    expect(replacement[1]?.source).toBe("history");
    expect(replacement[2]?.previousRoute).toBeUndefined();
    expect(otherApp).toHaveLength(1);
    expect(otherApp[0]?.previousRoute).toBeUndefined();
  });

  test("preserves escaped concrete paths and permits an eligible return after an error", async () => {
    const events: SiteAnalyticsEvent[] = [];
    const sink = createAnalyticsSink(() => event => events.push(event));
    sink(receipt("/docs/articles/caching%20now?tab=one#summary", "/articles/:slug", "mount"));
    sink(receipt("/docs/articles/caching%20now?tab=one#summary", "/articles/:slug"));
    sink(receipt("/docs/articles/hydration", "/articles/:slug"));
    sink(receipt("/docs/articles/hydration", undefined));
    sink(receipt("/docs/articles/hydration", "/articles/:slug", "history"));
    await settleDelivery();

    expect(events).toHaveLength(3);
    expect(events.map(event => event.routePattern)).toEqual([
      "/articles/:slug", "/articles/:slug", "/articles/:slug",
    ]);
    expect(events.map(event => event.pathname)).toEqual([
      "/docs/articles/caching%20now", "/docs/articles/hydration", "/docs/articles/hydration",
    ]);
    expect(events[2]?.previousRoute).toEqual({ routePattern: "/articles/:slug", pathname: "/docs/articles/hydration" });
    expect(events[0]?.pathname).toBe("/docs/articles/caching%20now");
    expect(events.map(event => Object.keys(event).sort())).toEqual([
      ["commitMs", "eventId", "name", "pathname", "routePattern", "source"],
      ["commitMs", "eventId", "name", "pathname", "previousRoute", "routePattern", "source"],
      ["commitMs", "eventId", "name", "pathname", "previousRoute", "routePattern", "source"],
    ]);
    expect(JSON.stringify(events)).toContain("caching%20now");
    expect(JSON.stringify(events)).toContain("hydration");
    expect(JSON.stringify(events)).not.toContain("tab");
    expect(events.every(event => /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(event.eventId))).toBe(true);
    expect(new Set(events.map(event => event.eventId)).size).toBe(events.length);
    expect(events.every(event => Number.isFinite(event.commitMs) && event.commitMs >= 0)).toBe(true);
    expect(events[0]?.commitMs).toBe(12.5);
    expect(Object.isFrozen(events[0])).toBe(true);
    expect(Object.isFrozen(events[2]?.previousRoute)).toBe(true);
  });

  test("captures the receiver at commit and isolates synchronous and asynchronous failures", async () => {
    const captured: SiteAnalyticsEvent[] = [];
    let callback: ((event: SiteAnalyticsEvent) => void | Promise<void>) = event => captured.push(event);
    const sink = createAnalyticsSink(() => callback);
    sink(receipt("/one", "/one"));
    callback = () => { throw new Error("sync callback failure"); };
    sink(receipt("/two", "/two"));
    callback = () => Promise.reject(new Error("async callback failure"));
    sink(receipt("/three", "/three"));
    sink(receipt("/four", "/four"));
    await settleDelivery();

    expect(captured).toHaveLength(1);
    expect(captured[0]?.routePattern).toBe("/one");
  });
});

describe("registered route metadata for analytics", () => {
  test("captures the normalized base route only for eligible ready loads", async () => {
    class ArticlePage extends Page {
      override body() { return "article"; }
    }
    class HomePage extends Page {
      override body() { return "home"; }
    }
    class BrokenArticlePage extends Page {
      override body(): never { throw new Error("page failed"); }
    }
    const routes = new RouteBook("/docs/");
    routes.add("/", HomePage);
    routes.add("/articles/:slug/", ArticlePage);
    routes.add("/broken/:slug", BrokenArticlePage);
    const load = (path: string, error?: number) => loadPage({
      app: {}, routes, globalGuards: [], errors: new Map(), url: toURL(path), data: {}, signal: new AbortController().signal,
      ...(error === undefined ? {} : { error }),
    });

    const home = await load("/docs");
    const eligible = await load("/docs/articles/caching?tab=one#summary");
    const unmatched = await load("/elsewhere");
    const forcedError = await load("/docs/articles/caching", 500);
    const renderedFailure = await load("/docs/broken/caching");

    expect(home.kind).toBe("ready");
    if (home.kind === "ready") expect(home.route).toBe("/");
    expect(eligible.kind).toBe("ready");
    if (eligible.kind === "ready") expect(eligible.route).toBe("/articles/:slug");
    expect(unmatched.kind).toBe("ready");
    if (unmatched.kind === "ready") expect(unmatched.route).toBeUndefined();
    expect(forcedError.kind).toBe("ready");
    if (forcedError.kind === "ready") expect(forcedError.route).toBeUndefined();
    expect(renderedFailure.kind).toBe("ready");
    if (renderedFailure.kind === "ready") expect(renderedFailure.route).toBeUndefined();
  });
});
