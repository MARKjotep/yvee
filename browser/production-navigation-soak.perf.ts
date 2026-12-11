import { expectTracingNotRetainingStyles } from "./fixture/lifecycle-tracing";
import { expect, test, type CDPSession, type Page } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

// Retained-on-failure traces still collect DOM snapshots during a passing run.
test.use({ trace: "off" });

const enabled = process.env.YVEE_LIFECYCLE_SOAK === "1";
const configuredBase = process.env.YVEE_BUN_BASE_PATH && process.env.YVEE_BUN_BASE_PATH !== "/"
  ? `/${process.env.YVEE_BUN_BASE_PATH.split("/").filter(Boolean).join("/")}`
  : "";
const appPath = (path: string) => `${configuredBase}${path}`;
const routeCases = [
  { path: "/features", label: "Features route", css: "/styles/features.css" },
  { path: "/studio", label: "Make room for better ideas.", css: "/styles/studio.css" },
  { path: "/metadata", label: "One request, two runtimes.", css: "/styles/metadata.css" },
  { path: "/dashboard", label: "Operations at a glance.", css: "/styles/dashboard.css" },
] as const;

test("production navigation lifecycle soak with matched idle control", async ({ context, browserName, baseURL }, testInfo) => {
  test.skip(!enabled, "Opt-in production lifecycle diagnostic; set YVEE_LIFECYCLE_SOAK=1");
  test.skip(browserName !== "chromium", "CDP heap and DOM counters require Chromium");
  test.setTimeout(600_000);
  const testedSourceSha = process.env.YVEE_SOURCE_SHA ?? process.env.GITHUB_SHA ?? "unrecorded-local-source";
  const treatment = await context.newPage();
  const control = await context.newPage();
  const pageErrors: string[] = [];
  const failedRequests: string[] = [];
  const routeChunkResponses: Array<{ url: string; status: number }> = [];
  for (const page of [treatment, control]) {
    page.on("pageerror", error => pageErrors.push(error.message));
    page.on("requestfailed", request => failedRequests.push(`${request.method()} ${request.url()}: ${request.failure()?.errorText ?? "failed"}`));
    page.on("response", response => {
      if (/\/client\/(?!index\.js$)[^/]+\.js(?:\?|$)/.test(response.url()))
        routeChunkResponses.push({ url: response.url(), status: response.status() });
    });
    const response = await page.goto(appPath("/"));
    expect(response?.status()).toBe(200);
    await expect(page.locator("body")).toHaveAttribute("data-yvee-ready", "true");
    await expectTracingNotRetainingStyles(page);
    await expect(page.getByRole("heading", { name: "Home route" })).toBeVisible();
  }
  const treatmentCdp = await context.newCDPSession(treatment);
  const controlCdp = await context.newCDPSession(control);
  for (const cdp of [treatmentCdp, controlCdp]) await cdp.send("HeapProfiler.enable");

  async function directState(page: Page) {
    return page.evaluate(() => ({
      url: `${location.pathname}${location.search}`,
      ready: document.body.getAttribute("data-yvee-ready"),
      shellCount: document.querySelectorAll("main.app-shell").length,
      routeCards: document.querySelectorAll(".route-card, .dashboard-tab").length,
      heading: document.querySelector(".route-card h1, .dashboard-tab h1")?.textContent?.trim() ?? null,
      stylesheetLinks: Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')).map(link => new URL(link.href).pathname),
      connectedRouteNodes: document.querySelectorAll(".route-card, .route-card *, .dashboard-tab, .dashboard-tab *").length,
    }));
  }
  async function navigateAndCheck(page: Page, route: typeof routeCases[number]) {
    const previousRoute = await page.locator(".route-card, .dashboard-tab").elementHandle();
    expect(previousRoute).not.toBeNull();
    await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: route.path.startsWith("/dashboard") ? "Dashboard" : route.path === "/metadata" ? "SSR data" : route.path === "/studio" ? "Studio" : "Features" }).click();
    if (route.path.startsWith("/dashboard")) {
      await expect(page.getByRole("heading", { name: route.label })).toBeVisible();
    }
    const expectedUrl = new URL(appPath(route.path), baseURL);
    await expect.poll(() => new URL(page.url()).pathname).toBe(expectedUrl.pathname);
    if (route.path !== "/dashboard")
      await expect.poll(() => new URL(page.url()).search).toBe(expectedUrl.search);
    await expect(page.locator("body")).toHaveAttribute("data-yvee-ready", "true");
    await expect(page.locator(".route-card h1, .dashboard-tab h1")).toHaveText(route.label);
    await expect.poll(async () => (await directState(page)).stylesheetLinks.some(href => href === `${configuredBase}${route.css}`)).toBe(true);
    const current = page.locator(".route-card, .dashboard-tab");
    expect(await current.count()).toBe(1);
    expect(await previousRoute!.evaluate(node => node.isConnected)).toBe(false);
    await previousRoute!.dispose();
    const state = await directState(page);
    expect(state.shellCount).toBe(1);
    expect(state.routeCards).toBe(1);
    expect(state.heading).toBe(route.label);
    return state;
  }
  async function backHome(page: Page) {
    await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Home", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${appPath("/").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`));
    await expect(page.locator(".route-card h1")).toHaveText("Home route");
    await expect.poll(async () => (await directState(page)).stylesheetLinks.some(href => href === `${configuredBase}/styles/home.css`)).toBe(true);
  }
  async function sample(page: Page, cdp: CDPSession) {
    await cdp.send("HeapProfiler.collectGarbage");
    const heap = await cdp.send("Runtime.getHeapUsage");
    const dom = await cdp.send("Memory.getDOMCounters");
    return { heapUsedBytes: heap.usedSize, documents: dom.documents, nodes: dom.nodes, jsEventListeners: dom.jsEventListeners, connectedRouteNodes: await page.locator(".route-card, .route-card *").count(), state: await directState(page) };
  }
  async function snapshot(cdp: CDPSession, name: string) {
    const chunks: string[] = [];
    const receive = (event: { chunk: string }) => chunks.push(event.chunk);
    cdp.on("HeapProfiler.addHeapSnapshotChunk", receive);
    try {
      await cdp.send("HeapProfiler.collectGarbage");
      await cdp.send("HeapProfiler.takeHeapSnapshot", { reportProgress: false });
    } finally { cdp.off("HeapProfiler.addHeapSnapshotChunk", receive); }
    const path = testInfo.outputPath(name);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, Buffer.from(chunks.join("")));
    await testInfo.attach(name, { path, contentType: "application/json" });
    return { path, chunks: chunks.length, bytes: Buffer.byteLength(chunks.join("")) };
  }
  const warmup = async () => {
    for (const route of routeCases) { await navigateAndCheck(treatment, route); await backHome(treatment); }
    for (const route of routeCases) { await navigateAndCheck(control, route); await backHome(control); }
  };
  await warmup();
  const treatmentBaseline = await sample(treatment, treatmentCdp);
  const controlBaseline = await sample(control, controlCdp);
  const baselineSnapshots = {
    treatment: await snapshot(treatmentCdp, "production-navigation-treatment-baseline.heapsnapshot"),
    control: await snapshot(controlCdp, "production-navigation-idle-baseline.heapsnapshot"),
  };
  const treatmentSamples: Awaited<ReturnType<typeof sample>>[] = [];
  const controlSamples: Awaited<ReturnType<typeof sample>>[] = [];
  const cycleDurationsMs: number[] = [];
  for (let cycle = 0; cycle < 100; cycle++) {
    const route = routeCases[cycle % routeCases.length]!;
    const started = performance.now();
    await navigateAndCheck(treatment, route);
    await backHome(treatment);
    cycleDurationsMs.push(performance.now() - started);
    // A matched idle page remains mounted on the warmed home route.
    treatmentSamples.push(await sample(treatment, treatmentCdp));
    controlSamples.push(await sample(control, controlCdp));
  }
  const treatmentFinal = await sample(treatment, treatmentCdp);
  const controlFinal = await sample(control, controlCdp);
  const evidence = {
    kind: "yvee-production-navigation-lifecycle-soak",
    testedSourceSha,
    baseURL,
    basePath: configuredBase || "/",
    browser: browserName,
    cycles: 100,
    warmup: { cyclesPerPage: routeCases.length, routes: routeCases.map(route => route.path) },
    treatmentBaseline, controlBaseline, treatmentSamples, controlSamples, treatmentFinal, controlFinal,
    cycleDurationsMs,
    routeChunkResponses,
    pageErrors,
    failedRequests,
    limitations: "One Chromium context with interleaved treatment and idle control; CDP heap totals and snapshots are diagnostic and do not alone establish source ownership.",
  };
  const finalSnapshots = {
    treatment: await snapshot(treatmentCdp, "production-navigation-treatment.heapsnapshot"),
    control: await snapshot(controlCdp, "production-navigation-idle-control.heapsnapshot"),
  };
  const snapshots = { baseline: baselineSnapshots, final: finalSnapshots };
  const report = { ...evidence, snapshots };
  await testInfo.attach("production-navigation-soak.json", { body: JSON.stringify(report, null, 2), contentType: "application/json" });
  const summarize = (samples: typeof treatmentSamples, baseline: number, final: number) => ({
    baselineHeapBytes: baseline,
    finalHeapBytes: final,
    endDeltaBytes: final - baseline,
    sampleRangeBytes: {
      min: Math.min(...samples.map(sample => sample.heapUsedBytes)),
      max: Math.max(...samples.map(sample => sample.heapUsedBytes)),
    },
    final: samples.at(-1)?.state,
  });
  const sortedDurations = [...cycleDurationsMs].sort((a, b) => a - b);
  console.log(`production navigation soak summary: ${JSON.stringify({
    testedSourceSha,
    baseURL,
    browser: browserName,
    cycles: 100,
    warmupRoutes: routeCases.map(route => route.path),
    treatment: summarize(treatmentSamples, treatmentBaseline.heapUsedBytes, treatmentFinal.heapUsedBytes),
    idleControl: summarize(controlSamples, controlBaseline.heapUsedBytes, controlFinal.heapUsedBytes),
    directInvariantRanges: {
      treatmentNodes: [Math.min(...treatmentSamples.map(sample => sample.nodes)), Math.max(...treatmentSamples.map(sample => sample.nodes))],
      treatmentListeners: [Math.min(...treatmentSamples.map(sample => sample.jsEventListeners)), Math.max(...treatmentSamples.map(sample => sample.jsEventListeners))],
      controlNodes: [Math.min(...controlSamples.map(sample => sample.nodes)), Math.max(...controlSamples.map(sample => sample.nodes))],
      controlListeners: [Math.min(...controlSamples.map(sample => sample.jsEventListeners)), Math.max(...controlSamples.map(sample => sample.jsEventListeners))],
    },
    cycleDurationMs: { median: sortedDurations[49], p95: sortedDurations[94], max: sortedDurations.at(-1) },
    chunkStatuses: routeChunkResponses.map(response => response.status),
    pageErrors,
    failedRequests,
    snapshots,
  })}`);
  expect(treatmentFinal.state).toMatchObject({ ready: "true", shellCount: 1, routeCards: 1, heading: "Home route" });
  expect(controlFinal.state).toMatchObject({ ready: "true", shellCount: 1, routeCards: 1, heading: "Home route" });
  expect(treatmentSamples).toHaveLength(100);
  expect(controlSamples).toHaveLength(100);
  expect(routeChunkResponses.some(response => response.status === 200 && /\/client\/(?!index\.js$)[^/]+\.js/.test(response.url))).toBe(true);
  expect(pageErrors).toEqual([]);
  expect(failedRequests).toEqual([]);
  for (const snapshot of [
    snapshots.baseline.treatment,
    snapshots.baseline.control,
    snapshots.final.treatment,
    snapshots.final.control,
  ]) expect(snapshot.bytes).toBeGreaterThan(0);
  await treatmentCdp.detach();
  await controlCdp.detach();
});
