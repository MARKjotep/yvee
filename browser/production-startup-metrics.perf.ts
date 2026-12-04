import { expect, test, type Page } from "@playwright/test";

const metricNames = [
  "V8CompileDuration",
  "ScriptDuration",
  "TaskDuration",
  "JSHeapUsedSize",
] as const;

type MetricName = typeof metricNames[number];

// CDP tracing timestamps and durations are in microseconds. These categories
// include renderer timeline spans and V8's compile/parse instrumentation.
const traceCategories = ["devtools.timeline", "v8", "disabled-by-default-v8.compile"];
type TraceEvent = {
  name?: string;
  cat?: string;
  ph?: string;
  ts?: number;
  dur?: number;
  pid?: number;
  tid?: number;
  args?: unknown;
};

function traceSpans(events: TraceEvent[]) {
  const stacks = new Map<string, TraceEvent[]>();
  const spans: Array<{ name: string; category: string; durationUs: number; ts: number; pid: number; tid: number; args: unknown }> = [];
  const record = (event: TraceEvent, durationUs: number) => {
    if (!event.name || !/(?:parse|compil|evaluatescript|functioncall|v8\.execute)/i.test(event.name) ||
        event.ts === undefined || event.pid === undefined || event.tid === undefined || durationUs < 0) return;
    spans.push({ name: event.name, category: event.cat ?? "", durationUs, ts: event.ts,
      pid: event.pid, tid: event.tid, args: event.args ?? null });
  };
  for (const event of [...events].sort((a, b) => (a.ts ?? 0) - (b.ts ?? 0))) {
    if (event.pid === undefined || event.tid === undefined) continue;
    const key = `${event.pid}:${event.tid}`;
    if (event.ph === "X" && event.dur !== undefined) record(event, event.dur);
    if (event.ph === "B") {
      const stack = stacks.get(key) ?? [];
      stack.push(event);
      stacks.set(key, stack);
    } else if (event.ph === "E") {
      const start = stacks.get(key)?.pop();
      if (start?.ts !== undefined && event.ts !== undefined) record(start, event.ts - start.ts);
    }
  }
  return spans;
}

function observedTraceNames(spans: ReturnType<typeof traceSpans>) {
  const counts = new Map<string, number>();
  for (const span of spans) counts.set(span.name, (counts.get(span.name) ?? 0) + 1);
  return Object.fromEntries(counts);
}

function selectedMetrics(metrics: Array<{ name: string; value: number }>) {
  const values = new Map(metrics.map(({ name, value }) => [name, value]));
  return Object.fromEntries(metricNames.map((name) => [name, values.get(name) ?? null])) as
    Record<MetricName, number | null>;
}

test("production startup CDP metrics on Chromium", async ({ browser, browserName }) => {
  test.skip(browserName !== "chromium", "Production CDP metrics are Chromium-specific");

  const baseURL = `http://127.0.0.1:${process.env.YVEE_BUN_PORT ?? 3853}`;
  const visitReadyTasks = async (page: Page) => {
    const response = await page.goto(new URL("/tasks", baseURL).href);
    expect(response?.status()).toBe(200);
    await expect(page.locator("body")).toHaveAttribute("data-yvee-ready", "true");
    await expect(page.getByRole("heading", { name: "Task list" })).toBeVisible();
    await expect(page.getByText("Prepare release notes")).toBeVisible();
  };

  const samples = [];
  for (let index = 0; index < 5; index++) {
    const context = await browser.newContext();
    const page = await context.newPage();
    const session = await page.context().newCDPSession(page);
    try {
      await session.send("Network.enable");
      await session.send("Network.setCacheDisabled", { cacheDisabled: true });
      await session.send("Performance.enable");
      const before = selectedMetrics((await session.send("Performance.getMetrics")).metrics);
      const events: TraceEvent[] = [];
      session.on("Tracing.dataCollected", ({ value }) => events.push(...value as TraceEvent[]));
      let dataLossOccurred: boolean | null = null;
      const tracingComplete = new Promise<void>((resolve) => session.once("Tracing.tracingComplete", (result) => {
        dataLossOccurred = result.dataLossOccurred ?? null;
        resolve();
      }));
      await session.send("Tracing.start", { categories: traceCategories.join(","), transferMode: "ReportEvents" });
      try {
        await visitReadyTasks(page);
      } finally {
        await session.send("Tracing.end");
        await tracingComplete;
      }
      const after = selectedMetrics((await session.send("Performance.getMetrics")).metrics);
      const navigation = await page.evaluate(() => {
        const entry = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
        if (!entry) return null;
        return {
          startTime: entry.startTime,
          duration: entry.duration,
          responseStart: entry.responseStart,
          domInteractive: entry.domInteractive,
          domContentLoadedEventEnd: entry.domContentLoadedEventEnd,
          loadEventEnd: entry.loadEventEnd,
        };
      });

      const spans = traceSpans(events);
      samples.push({
        sample: index + 1,
        userAgent: await page.evaluate(() => navigator.userAgent),
        cdp: {
          before,
          after,
          delta: Object.fromEntries(metricNames.map((name) => [
            name,
            before[name] === null || after[name] === null ? null : after[name]! - before[name]!,
          ])) as Record<MetricName, number | null>,
        },
        trace: {
          dataLossOccurred,
          // Raw observed spans are retained individually: nested and background
          // spans must not be added together as an exclusive page cost.
          observedNames: observedTraceNames(spans),
          spans,
        },
        navigation,
      });
    } finally {
      await session.detach();
      await context.close();
    }
  }

  console.log(JSON.stringify({
    measurement: "production-startup-cdp-metrics",
    route: "/tasks",
    browser: "Chromium",
    warmupCount: 0,
    contextMode: "fresh non-persistent context per sample; network cache disabled",
    traceCategories,
    sampleCount: samples.length,
    buildMode: "YVEE_BUN_PRODUCTION=1; minified/split demo served by examples/yvee-bun/server.ts",
    interpretation: "CDP metric deltas cover observed page work during navigation/readiness, not isolated parser or script-execution time. V8CompileDuration remains unavailable when zero. Trace spans are observed events during the collection window, potentially including other threads or processes, nested work and unrelated activity; they do not establish an exclusive route cost. Missing spans do not imply zero cost. JSHeapUsedSize is a gauge; its delta is only the before/after change. Navigation timings are separate browser timing fields.",
    samples,
  }, null, 2));
});
