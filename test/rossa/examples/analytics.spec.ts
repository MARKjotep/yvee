import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { startLiveServer } from "../harness/live-server";

const repoRoot = resolve(import.meta.dirname, "../../..");
const appEntry = "examples/site-analytics/server.ts";
const preferenceKey = "yvee.site-analytics.delivery";
const allowedRoutes = new Set(["/", "/articles/:slug", "/events/signup", "/events/product"]);

type Event = {
  name: string;
  eventId: string;
  routePattern: string;
  previousRoutePattern?: string;
  source: string;
  commitMs: number;
};

async function host(browser: Browser, enabled: boolean, basePath: string) {
  const server = await startLiveServer({
    entry: appEntry,
    basePath,
    portEnv: "YVEE_ANALYTICS_PORT",
    basePathEnv: "YVEE_ANALYTICS_BASE_PATH",
    originEnv: "YVEE_ANALYTICS_ORIGIN",
    publicOriginEnv: "",
    env: ({ outputDir }) => ({
      YVEE_ANALYTICS_ENABLED: enabled ? "1" : "0",
      YVEE_ANALYTICS_DB: join(outputDir, "analytics.sqlite"),
    }),
    startupPath: "/",
    startupTimeoutMs: 60_000,
  });
  return { server, dbPath: join(server.outputDir, "analytics.sqlite") };
}

function eventsFrom(page: Page, endpoint: string): Event[] {
  const events: Event[] = [];
  page.on("request", request => {
    if (request.method() !== "POST" || request.url() !== endpoint) return;
    try { events.push(JSON.parse(request.postData() ?? "null") as Event); } catch { /* Asserted through missing event below. */ }
  });
  return events;
}

async function waitForEvents(events: Event[], statuses: number[], count: number): Promise<void> {
  await expect.poll(() => events.length, { timeout: 8_000 }).toBe(count);
  await expect.poll(() => statuses.length, { timeout: 8_000 }).toBe(count);
  expect(statuses.slice(0, count), `unexpected analytics POST statuses: ${statuses.join(",")}; events: ${JSON.stringify(events)}`).toEqual(Array(count).fill(204));
}

function report(dbPath: string) {
  const bun = process.env.BUN_EXECUTABLE ?? "bun";
  const output = execFileSync(bun, ["run", "examples/site-analytics/report.ts", dbPath], {
    cwd: repoRoot,
    encoding: "utf8",
    timeout: 15_000,
  });
  return JSON.parse(output) as {
    pageViewsByDay: Array<{ day: string; count: number }>;
    topRoutes: Array<{ route: string; count: number }>;
    p95CommitMsBySource: Array<{ source: string; p95Ms: number | null; overflow: boolean }>;
    htmlGetsByDay: Array<{ day: string; count: number }>;
  };
}

function persistedCounts(dbPath: string) {
  const bun = process.env.BUN_EXECUTABLE ?? "bun";
  const output = execFileSync(bun, ["-e", `
    import { Database } from "bun:sqlite";
    const db = new Database(${JSON.stringify(dbPath)}, { readonly: true });
    const count = (table) => db.query("SELECT COALESCE(SUM(count), 0) AS count FROM " + table).get().count;
    console.log(JSON.stringify({ views: count("page_views"), receipts: db.query("SELECT COUNT(*) AS count FROM receipts").get().count, htmlGets: count("html_gets") }));
    db.close();
  `], { cwd: repoRoot, encoding: "utf8", timeout: 15_000 });
  return JSON.parse(output) as { views: number; receipts: number; htmlGets: number };
}

async function closeContext(context: BrowserContext | undefined) {
  if (context) await context.close();
}

async function verifyMount(browser: Browser, mountPath: string) {
      const disabled = await host(browser, false, mountPath);
      let disabledContext: BrowserContext | undefined;
      try {
        disabledContext = await browser.newContext();
        const page = await disabledContext.newPage();
        const disabledEvents = eventsFrom(page, disabled.server.url("/analytics"));
        const home = await page.goto(disabled.server.url("/"));
        expect(home?.status()).toBe(200);
        await expect(page.getByRole("heading", { name: "Site analytics sample" })).toBeVisible();
        await page.getByRole("link", { name: "Caching" }).click();
        await expect(page.getByText("Viewing the caching article.")).toBeVisible();
        expect(disabledEvents).toHaveLength(0);
        const disabledPost = await page.request.post(disabled.server.url("/analytics"), {
          headers: { origin: disabled.server.origin, "content-type": "application/json" },
          data: { name: "page_view" },
        });
        expect(disabledPost.status()).toBe(404);
        expect(existsSync(disabled.dbPath)).toBe(false);
      } finally {
        await closeContext(disabledContext);
        await disabled.server.close();
      }

      const noConsent = await host(browser, true, mountPath);
      let noConsentContext: BrowserContext | undefined;
      try {
        noConsentContext = await browser.newContext();
        const page = await noConsentContext.newPage();
        const noConsentEvents = eventsFrom(page, noConsent.server.url("/analytics"));
        const response = await page.goto(noConsent.server.url("/"));
        expect(response?.status()).toBe(200);
        await page.getByRole("link", { name: "Caching" }).click();
        await expect(page.getByText("Viewing the caching article.")).toBeVisible();
        await page.waitForTimeout(150);
        expect(noConsentEvents).toHaveLength(0);
        const counts = persistedCounts(noConsent.dbPath);
        expect(counts).toEqual({ views: 0, receipts: 0, htmlGets: 2 });
      } finally {
        await closeContext(noConsentContext);
        await noConsent.server.close();
      }

      const enabled = await host(browser, true, mountPath);
      let context: BrowserContext | undefined;
      try {
        // The harness readiness probe and two ordinary HTML GETs count independently from page views.
        for (const path of ["/", "/articles/caching"]) {
          const response = await fetch(enabled.server.url(path));
          expect(response.status).toBe(200);
          expect(response.headers.get("content-type")).toContain("text/html");
          await response.body?.cancel();
        }
        context = await browser.newContext();
        await context.addInitScript(({ key }) => localStorage.setItem(key, "enabled"), { key: preferenceKey });
        const page = await context.newPage();
        const analyticsEndpoint = enabled.server.url("/analytics");
        const events = eventsFrom(page, analyticsEndpoint);
        let browserHtmlGets = 0;
        page.on("response", response => {
          if (response.request().method() === "GET" && response.request().resourceType() === "document" && response.status() < 400) browserHtmlGets++;
        });
        const statuses: number[] = [];
        page.on("response", response => {
          if (response.request().method() === "POST" && response.url() === analyticsEndpoint) statuses.push(response.status());
        });
        const customEvents: unknown[] = [];
        page.on("console", async message => {
          if (message.text().startsWith("App-owned analytics event")) {
            const payload = await message.args()[1]?.jsonValue().catch(() => undefined);
            customEvents.push(payload);
          }
        });
        const initial = await page.goto(enabled.server.url("/"));
        expect(initial?.status()).toBe(200);
        await waitForEvents(events, statuses, 1);

        await page.getByRole("link", { name: "Caching" }).click();
        await expect(page.getByText("Viewing the caching article.")).toBeVisible();
        await waitForEvents(events, statuses, 2);
        await page.getByRole("link", { name: "Hydration" }).click();
        await expect(page.getByText("Viewing the hydration article.")).toBeVisible();
        await waitForEvents(events, statuses, 3);
        await page.goBack();
        await expect(page.getByText("Viewing the caching article.")).toBeVisible();
        await waitForEvents(events, statuses, 4);

        const expected = [
          { routePattern: "/", source: "mount" },
          { routePattern: "/articles/:slug", source: "navigation", previousRoutePattern: "/" },
          { routePattern: "/articles/:slug", source: "navigation", previousRoutePattern: "/articles/:slug" },
          { routePattern: "/articles/:slug", source: "history", previousRoutePattern: "/articles/:slug" },
        ];
        for (const [index, shape] of expected.entries()) {
          const event = events[index]!;
          expect(event).toMatchObject(shape);
          expect(event.name).toBe("page_view");
          expect(event.eventId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
          expect(event.commitMs).toEqual(expect.any(Number));
          expect(event.commitMs).toBeGreaterThanOrEqual(0);
          expect(allowedRoutes.has(event.routePattern)).toBe(true);
          expect(Object.keys(event).sort()).toEqual(
            (shape.previousRoutePattern === undefined
              ? ["commitMs", "eventId", "name", "routePattern", "source"]
              : ["commitMs", "eventId", "name", "previousRoutePattern", "routePattern", "source"]).sort(),
          );
        }
        expect(new Set(events.slice(0, 4).map(event => event.eventId)).size).toBe(4);
        expect(JSON.stringify(events.slice(0, 4))).not.toMatch(/caching|hydration|path|query|hash|visitor|referrer/i);

        await page.getByRole("link", { name: "Signup event" }).click();
        await expect(page.getByRole("heading", { name: "Signup completion event" })).toBeVisible();
        await waitForEvents(events, statuses, 5);
        await page.getByRole("button", { name: "Complete sample signup" }).click();
        await expect.poll(() => customEvents.length).toBe(1);
        expect(customEvents[0]).toMatchObject({ name: "signup_completed", properties: { plan: "starter" }, occurredAt: expect.any(String) });
        expect(events).toHaveLength(5);

        await page.getByRole("link", { name: "Cart event" }).click();
        await expect(page.getByRole("heading", { name: "Cart event" })).toBeVisible();
        await waitForEvents(events, statuses, 6);
        await page.getByRole("button", { name: "Add sample item to cart" }).click();
        await expect.poll(() => customEvents.length).toBe(2);
        expect(customEvents[1]).toMatchObject({ name: "add_to_cart", properties: { productId: 123, quantity: 1 }, occurredAt: expect.any(String) });
        expect(events).toHaveLength(6);

        await page.getByRole("button", { name: "Disable analytics delivery" }).click();
        await page.getByRole("link", { name: "Home", exact: true }).click();
        await expect(page.getByText("Choose an article route.")).toBeVisible();
        await page.waitForTimeout(150);
        expect(events).toHaveLength(6);

        const state = persistedCounts(enabled.dbPath);
        expect(browserHtmlGets).toBe(1);
        expect(state).toEqual({ views: 6, receipts: 6, htmlGets: 3 + browserHtmlGets });
        const aggregates = report(enabled.dbPath);
        expect(aggregates.pageViewsByDay.reduce((sum, row) => sum + row.count, 0)).toBe(6);
        expect(aggregates.topRoutes).toEqual([
          { route: "/articles/:slug", count: 3 },
          { route: "/", count: 1 },
          { route: "/events/product", count: 1 },
          { route: "/events/signup", count: 1 },
        ]);
        expect(aggregates.htmlGetsByDay.reduce((sum, row) => sum + row.count, 0)).toBe(3 + browserHtmlGets);
        expect(state.htmlGets).toBe(3 + browserHtmlGets);
      } finally {
        await closeContext(context);
        await enabled.server.close();
      }

      const collector = await host(browser, true, mountPath);
      try {
        const event: Event = {
          name: "page_view",
          eventId: "123e4567-e89b-42d3-a456-426614174000",
          routePattern: "/articles/:slug",
          previousRoutePattern: "/",
          source: "navigation",
          commitMs: 14,
        };
        const endpoint = collector.server.url("/analytics");
        const post = (payload: string, headers: Record<string, string> = {}) => fetch(endpoint, {
          method: "POST",
          headers: { origin: collector.server.origin, "content-type": "application/json", ...headers },
          body: payload,
        });
        expect((await post(JSON.stringify(event))).status).toBe(204);
        expect((await post(JSON.stringify(event))).status).toBe(204);
        expect((await post(JSON.stringify(event), { origin: "https://wrong.example.test" })).status).toBe(403);
        expect((await post(JSON.stringify(event), { "content-type": "text/plain" })).status).toBe(415);
        expect((await post(JSON.stringify({ ...event, routePattern: "/articles/private-user?secret#fragment" }))).status).toBe(400);
        expect((await post(JSON.stringify({ ...event, pathname: "/articles/private-user" }))).status).toBe(400);
        expect((await post("x".repeat(1025))).status).toBe(413);
        const state = persistedCounts(collector.dbPath);
        expect(state).toEqual({ views: 1, receipts: 1, htmlGets: 1 });
        const aggregates = report(collector.dbPath);
        expect(aggregates.topRoutes).toEqual([{ route: "/articles/:slug", count: 1 }]);
        expect(aggregates.htmlGetsByDay.reduce((sum, row) => sum + row.count, 0)).toBe(1);
      } finally {
        await collector.server.close();
      }
}

const requestedMount = process.env.YVEE_BUN_BASE_PATH;
const mountPaths = requestedMount === undefined
  ? ["/", "/journal"]
  : [requestedMount === "" ? "/" : requestedMount];

for (const mountPath of mountPaths) {
  const mountName = mountPath === "/" ? "root" : mountPath;
  test(`analytics delivery and persistence at ${mountName} mount`, async ({ browser }) => {
    test.setTimeout(120_000);
    await verifyMount(browser, mountPath);
  });
}
