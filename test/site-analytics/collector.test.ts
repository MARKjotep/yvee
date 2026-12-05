import { afterEach, describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createPageViewCollector, recordHtmlGet } from "../../examples/yvee-bun/site-analytics/collector";
import { readAnalyticsReport } from "../../examples/yvee-bun/site-analytics/report";

let scratch: string;
afterEach(async () => { if (scratch) await rm(scratch, { recursive: true, force: true }); scratch = ""; });
async function setup(clock = () => new Date("2026-12-04T23:59:00.000Z"), enabled = true) {
  scratch = await mkdtemp(join(tmpdir(), "yvee-site-analytics-"));
  const dbPath = join(scratch, "private", "analytics.sqlite");
  const handler = createPageViewCollector({ enabled, origin: "https://example.test/", routes: ["/", "/articles/:slug"], dbPath, clock });
  return { dbPath, handler };
}
const event = (eventId: string, overrides: Record<string, unknown> = {}) => ({ name: "page_view", eventId, routePattern: "/articles/:slug", previousRoutePattern: "/", source: "navigation", commitMs: 23, ...overrides });
function request(body: unknown, init: RequestInit = {}) {
  return new Request("https://example.test/analytics", { method: "POST", headers: { origin: "https://example.test", "content-type": "application/json" }, body: JSON.stringify(body), ...init });
}
const id = (tail: string) => `00000000-0000-4000-8000-${tail.padStart(12, "0")}`;

describe("site analytics collector", () => {
  test("aggregates exact UTC daily totals, top patterns, timing source p95 and HTML GETs", async () => {
    const { dbPath, handler } = await setup();
    for (const [n, source, route, ms] of [[1, "mount", "/", 0], [2, "navigation", "/articles/:slug", 23], [3, "navigation", "/articles/:slug", 61_001], [4, "history", "/articles/:slug", 23]] as const) {
      expect((await handler(request(event(id(String(n)), { source, routePattern: route, commitMs: ms, ...(source === "mount" ? { previousRoutePattern: undefined } : {}) })))).status).toBe(204);
    }
    recordHtmlGet(dbPath, new Date("2026-12-04T00:00:00Z"));
    recordHtmlGet(dbPath, new Date("2026-12-04T01:00:00Z"));
    expect(readAnalyticsReport(dbPath, 30, new Date("2026-12-04T23:00:00Z"))).toEqual({
      windowDays: 30,
      pageViewsByDay: [{ day: "2026-12-04", count: 4 }],
      topRoutes: [{ route: "/articles/:slug", count: 3 }, { route: "/", count: 1 }],
      p95CommitMsBySource: [{ source: "mount", p95Ms: 0, overflow: false }, { source: "navigation", p95Ms: null, overflow: true }, { source: "history", p95Ms: 30, overflow: false }],
      htmlGetsByDay: [{ day: "2026-12-04", count: 2 }],
    });
  });

  test("deduplicates concurrent retries and process-style reopen", async () => {
    const { dbPath, handler } = await setup();
    const payload = event(id("10"));
    const responses = await Promise.all(Array.from({ length: 8 }, () => handler(request(payload))));
    expect(responses.every((response) => response.status === 204)).toBe(true);
    const reopened = createPageViewCollector({ enabled: true, origin: "https://example.test", routes: ["/articles/:slug"], dbPath, clock: () => new Date("2026-12-04T23:59:00Z") });
    await reopened(request(payload));
    expect(readAnalyticsReport(dbPath).pageViewsByDay).toEqual([{ day: "2026-12-04", count: 1 }]);
  });

  test("rejects disabled, wrong method/origin, invalid schema and oversized streamed bodies without writes", async () => {
    const { dbPath, handler } = await setup();
    const disabled = createPageViewCollector({ enabled: false, origin: "https://example.test", routes: ["/"], dbPath, clock: () => new Date("2026-12-04Z") });
    expect((await disabled(request(event(id("20"))))).status).toBe(404);
    expect((await handler(new Request("https://example.test/analytics", { method: "GET" }))).status).toBe(405);
    expect((await handler(request(event(id("21")), { headers: { origin: "https://evil.test", "content-type": "application/json" } }))).status).toBe(403);
    expect((await handler(new Request("https://evil.test/analytics", { method: "POST", headers: { origin: "https://example.test", "content-type": "application/json" }, body: JSON.stringify(event(id("211"))) }))).status).toBe(403);
    expect((await handler(request(event(id("212")), { headers: { origin: "https://example.test", "content-type": "application/json", "content-length": "" } }))).status).toBe(413);
    expect((await handler(request({ ...event(id("22")), extra: true }))).status).toBe(400);
    expect((await handler(request(event(id("23"), { routePattern: "/secret/path" })))).status).toBe(400);
    expect((await handler(request({ ...event(id("231")), pathname: "/articles/private" }))).status).toBe(400);
    const stream = new ReadableStream<Uint8Array>({ start(controller) { controller.enqueue(new Uint8Array(1025)); controller.close(); } });
    const streamRequestInit: RequestInit & { duplex: "half" } = { method: "POST", headers: { origin: "https://example.test", "content-type": "application/json" }, body: stream, duplex: "half" };
    expect((await handler(new Request("https://example.test/analytics", streamRequestInit))).status).toBe(413);
    expect(readAnalyticsReport(dbPath).pageViewsByDay).toEqual([]);
  });

  test("constructing a disabled collector does not create its database directory or file", async () => {
    scratch = await mkdtemp(join(tmpdir(), "yvee-site-analytics-disabled-"));
    const dbPath = join(scratch, "not-created", "nested", "analytics.sqlite");
    const disabled = createPageViewCollector({ enabled: false, origin: "https://example.test", routes: ["/"], dbPath });
    expect(existsSync(join(scratch, "not-created"))).toBe(false);
    expect(existsSync(dbPath)).toBe(false);
    expect((await disabled(request(event(id("24"))))).status).toBe(404);
    expect(existsSync(join(scratch, "not-created"))).toBe(false);
    expect(existsSync(dbPath)).toBe(false);
  });

  test("HTML GET recording prunes independently to the current UTC day and prior 29 days", async () => {
    scratch = await mkdtemp(join(tmpdir(), "yvee-site-analytics-html-get-"));
    const dbPath = join(scratch, "analytics.sqlite");
    recordHtmlGet(dbPath, new Date("2026-11-30T23:59:59Z"));
    recordHtmlGet(dbPath, new Date("2026-12-01T00:00:00Z"));
    recordHtmlGet(dbPath, new Date("2026-12-30T12:00:00Z"));

    const db = new Database(dbPath, { readonly: true });
    try {
      expect(db.query("SELECT day FROM html_gets ORDER BY day").all()).toEqual([
        { day: "2026-12-01" },
        { day: "2026-12-30" },
      ]);
    } finally { db.close(); }
    expect(readAnalyticsReport(dbPath, 30, new Date("2026-12-30T23:59:59Z"))).toMatchObject({
      pageViewsByDay: [],
      htmlGetsByDay: [
        { day: "2026-12-01", count: 1 },
        { day: "2026-12-30", count: 1 },
      ],
    });
  });

  test("uses UTC receipt day and prunes receipt and aggregate data to 30 calendar days", async () => {
    let at = new Date("2026-12-01T23:59:59Z");
    const { dbPath, handler } = await setup(() => at);
    await handler(request(event(id("30"))));
    at = new Date("2026-12-02T00:00:01Z");
    await handler(request(event(id("31"), { source: "mount" })));
    at = new Date("2027-01-01T00:00:00Z");
    await handler(request(event(id("32"))));
    expect(readAnalyticsReport(dbPath, 30, at).pageViewsByDay).toEqual([{ day: "2027-01-01", count: 1 }]);
  });

  test("returns empty report for a missing database and validates reporting window", () => {
    scratch = "/tmp/yvee-site-analytics-missing";
    expect(readAnalyticsReport(join(scratch, "no.sqlite"))).toMatchObject({ pageViewsByDay: [], topRoutes: [], htmlGetsByDay: [] });
    expect(() => readAnalyticsReport("missing.sqlite", 31)).toThrow(RangeError);
  });
});
