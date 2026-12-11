import { expectTracingNotRetainingStyles } from "./fixture/lifecycle-tracing";
import { expect, test, type CDPSession, type Page } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { execFileSync } from "node:child_process";

// Retained-on-failure traces still collect DOM snapshots during a passing run.
test.use({ trace: "off" });

const enabled = process.env.YVEE_LIFECYCLE_PLATEAU === "1";
const configuredBase = process.env.YVEE_BUN_BASE_PATH && process.env.YVEE_BUN_BASE_PATH !== "/"
  ? `/${process.env.YVEE_BUN_BASE_PATH.split("/").filter(Boolean).join("/")}`
  : "";
const appPath = (path: string) => `${configuredBase}${path}`;
const routeCases = [
  { path: "/features", label: "Features route", css: "/styles/features.css", link: "Features" },
  { path: "/studio", label: "Make room for better ideas.", css: "/styles/studio.css", link: "Studio" },
  { path: "/metadata", label: "One request, two runtimes.", css: "/styles/metadata.css", link: "SSR data" },
  { path: "/dashboard", label: "Operations at a glance.", css: "/styles/dashboard.css", link: "Dashboard" },
] as const;

test("production navigation heap growth plateau diagnostic", async ({ context, browserName, baseURL }, testInfo) => {
  test.skip(!enabled, "Opt-in production lifecycle diagnostic; set YVEE_LIFECYCLE_PLATEAU=1");
  test.skip(browserName !== "chromium", "CDP heap and DOM counters require Chromium");
  test.setTimeout(900_000);
  let sourceHead = "unavailable";
  let sourceStatus = "unavailable";
  try {
    sourceHead = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
    sourceStatus = execFileSync("git", ["status", "--short"], { encoding: "utf8" }).trim() || "clean";
  } catch { /* Source identity remains explicit when git metadata is unavailable. */ }
  const testedSource = process.env.YVEE_SOURCE_SHA ?? process.env.GITHUB_SHA ?? `HEAD:${sourceHead};status:${sourceStatus}`;
  const treatment = await context.newPage();
  const control = await context.newPage();
  const pageErrors: string[] = [];
  const failedRequests: string[] = [];
  const routeChunkResponses: Array<{ url: string; status: number }> = [];
  for (const page of [treatment, control]) {
    page.on("pageerror", error => pageErrors.push(error.message));
    page.on("requestfailed", request => failedRequests.push(`${request.method()} ${request.url()}: ${request.failure()?.errorText ?? "failed"}`));
    page.on("response", response => {
      if (/\/client\/(?!index\.js$)[^/]+\.js(?:\?|$)/.test(response.url())) routeChunkResponses.push({ url: response.url(), status: response.status() });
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
    }));
  }
  async function navigateAndCheck(page: Page, route: typeof routeCases[number]) {
    const previousRoute = await page.locator(".route-card, .dashboard-tab").elementHandle();
    expect(previousRoute).not.toBeNull();
    await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: route.link, exact: true }).click();
    const expectedUrl = new URL(appPath(route.path), baseURL);
    await expect.poll(() => new URL(page.url()).pathname).toBe(expectedUrl.pathname);
    if (route.path !== "/dashboard") await expect.poll(() => new URL(page.url()).search).toBe(expectedUrl.search);
    await expect(page.locator("body")).toHaveAttribute("data-yvee-ready", "true");
    await expect(page.locator(".route-card h1, .dashboard-tab h1")).toHaveText(route.label);
    await expect.poll(async () => (await directState(page)).stylesheetLinks.some(href => href === `${configuredBase}${route.css}`)).toBe(true);
    await expect(page.locator(".route-card, .dashboard-tab")).toHaveCount(1);
    expect(await previousRoute!.evaluate(node => node.isConnected)).toBe(false);
    await previousRoute!.dispose();
    const state = await directState(page);
    expect(state.shellCount).toBe(1);
    expect(state.routeCards).toBe(1);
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
    return { heapUsedBytes: heap.usedSize, documents: dom.documents, nodes: dom.nodes, jsEventListeners: dom.jsEventListeners, state: await directState(page) };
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
  const warm = async () => {
    for (const route of routeCases) { await navigateAndCheck(treatment, route); await backHome(treatment); }
    for (const route of routeCases) { await navigateAndCheck(control, route); await backHome(control); }
  };
  async function checkpoint(label: string) {
    const [treatmentSample, controlSample] = await Promise.all([sample(treatment, treatmentCdp), sample(control, controlCdp)]);
    const [treatmentSnapshot, controlSnapshot] = await Promise.all([
      snapshot(treatmentCdp, `plateau-${label}-treatment.heapsnapshot`),
      snapshot(controlCdp, `plateau-${label}-control.heapsnapshot`),
    ]);
    return { treatment: treatmentSample, control: controlSample, snapshots: { treatment: treatmentSnapshot, control: controlSnapshot } };
  }
  await warm();
  const checkpoints: Record<string, unknown> = { warmedBaseline: await checkpoint("baseline") };
  for (let cycle = 0; cycle < 400; cycle++) {
    const route = routeCases[cycle % routeCases.length]!;
    await navigateAndCheck(treatment, route);
    await backHome(treatment);
    if (cycle === 99) checkpoints.cycle100 = await checkpoint("cycle100");
  }
  checkpoints.cycle400 = await checkpoint("cycle400");
  await treatment.waitForTimeout(30_000);
  await treatmentCdp.send("HeapProfiler.collectGarbage");
  await treatmentCdp.send("HeapProfiler.collectGarbage");
  await controlCdp.send("HeapProfiler.collectGarbage");
  await controlCdp.send("HeapProfiler.collectGarbage");
  checkpoints.postIdleGc = await checkpoint("post-idle-gc");
  const report = {
    kind: "yvee-production-navigation-plateau-diagnostic",
    testedSource,
    sourceHead,
    sourceStatus,
    testFileSha256: execFileSync("shasum", ["-a", "256", new URL(import.meta.url).pathname], { encoding: "utf8" }).trim().split(/\s+/)[0],
    baseURL,
    basePath: configuredBase || "/",
    browser: browserName,
    routeSet: routeCases.map(route => route.path),
    totalCycles: 400,
    checkpoints,
    routeChunkResponses,
    pageErrors,
    failedRequests,
    limitations: "HeapProfiler snapshots and Performance/DevTools memory totals are diagnostic categories. Aggregate name/type counts do not establish object identity, source ownership, or prove that growth is or is not a leak.",
  };
  await testInfo.attach("production-navigation-plateau.json", { body: JSON.stringify(report, null, 2), contentType: "application/json" });
  expect(pageErrors).toEqual([]);
  expect(failedRequests).toEqual([]);
  expect(routeChunkResponses.some(response => response.status === 200 && /\/client\/(?!index\.js$)[^/]+\.js/.test(response.url))).toBe(true);
  for (const name of ["warmedBaseline", "cycle100", "cycle400", "postIdleGc"]) {
    const item = checkpoints[name] as { treatment: Awaited<ReturnType<typeof sample>>; control: Awaited<ReturnType<typeof sample>>; snapshots: { treatment: { bytes: number }; control: { bytes: number } } };
    expect(item.treatment.state).toMatchObject({ ready: "true", shellCount: 1, routeCards: 1, heading: "Home route" });
    expect(item.control.state).toMatchObject({ ready: "true", shellCount: 1, routeCards: 1, heading: "Home route" });
    expect(item.snapshots.treatment.bytes).toBeGreaterThan(0);
    expect(item.snapshots.control.bytes).toBeGreaterThan(0);
  }
  await treatmentCdp.detach();
  await controlCdp.detach();
});
