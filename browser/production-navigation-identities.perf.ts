import { expectTracingNotRetainingStyles } from "./fixture/lifecycle-tracing";
import { expect, test, type CDPSession, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { inspectSnapshot } from "../scripts/lifecycle-retainer-identity";

// Retained-on-failure traces still collect DOM snapshots during a passing run.
test.use({ trace: "off" });

const enabled = process.env.YVEE_LIFECYCLE_IDENTITIES === "1";
const configuredBase = process.env.YVEE_BUN_BASE_PATH && process.env.YVEE_BUN_BASE_PATH !== "/"
  ? `/${process.env.YVEE_BUN_BASE_PATH.split("/").filter(Boolean).join("/")}`
  : "";
const appPath = (path: string) => `${configuredBase}${path}`;
const routes = [
  { path: "/features", label: "Features route", css: "/styles/features.css", link: "Features" },
  { path: "/studio", label: "Make room for better ideas.", css: "/styles/studio.css", link: "Studio" },
  { path: "/metadata", label: "One request, two runtimes.", css: "/styles/metadata.css", link: "SSR data" },
  { path: "/dashboard", label: "Operations at a glance.", css: "/styles/dashboard.css", link: "Dashboard" },
] as const;

type Probe = { nodes: Array<{ kind: "root" | "stylesheet"; route: string; ref: WeakRef<Element> }> };
type Identity = { cohort: string; heapObjectId: string };

test("production navigation exact heap identity diagnostic", async ({ context, browserName, baseURL }, testInfo) => {
  test.skip(!enabled, "Opt-in production lifecycle identity diagnostic");
  test.skip(browserName !== "chromium", "CDP heap identity requires Chromium");
  test.setTimeout(900_000);
  let sourceHead = "unavailable", sourceStatus = "unavailable";
  try {
    sourceHead = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
    sourceStatus = execFileSync("git", ["status", "--short"], { encoding: "utf8" }).trim() || "clean";
  } catch { /* Keep explicit unavailable source details. */ }
  const testedSource = process.env.YVEE_SOURCE_SHA ?? process.env.GITHUB_SHA ?? `HEAD:${sourceHead};status:${sourceStatus}`;
  const treatment = await context.newPage(), control = await context.newPage();
  const pages = [treatment, control], errors: string[] = [], failedRequests: string[] = [];
  for (const page of pages) {
    page.on("pageerror", error => errors.push(error.message));
    page.on("requestfailed", request => failedRequests.push(`${request.method()} ${request.url()}: ${request.failure()?.errorText ?? "failed"}`));
    await page.addInitScript(() => Object.assign(window, { __yveeIdentityProbe: { nodes: [] } as Probe }));
    const response = await page.goto(appPath("/"));
    expect(response?.status()).toBe(200);
    await expect(page.locator("body")).toHaveAttribute("data-yvee-ready", "true");
    await expectTracingNotRetainingStyles(page);
    await expect(page.getByRole("heading", { name: "Home route" })).toBeVisible();
  }
  const cdps = await Promise.all(pages.map(page => context.newCDPSession(page)));
  for (const cdp of cdps) {
    await cdp.send("HeapProfiler.enable");
    await cdp.send("HeapProfiler.startTrackingHeapObjects", { trackAllocations: false });
  }
  const identityErrors: string[] = [];
  const idResolutionAttempts: Array<{ cohort: string; attempts: number }> = [];
  let objectGroupSequence = 0;

  async function capture(cdp: CDPSession, expression: string, cohort: string): Promise<Identity> {
    const objectGroup = `yvee-production-identity-${++objectGroupSequence}`;
    try {
      const evaluated = await cdp.send("Runtime.evaluate", { expression, objectGroup, silent: true, returnByValue: false });
      if (evaluated.exceptionDetails) throw new Error("Runtime.evaluate returned exceptionDetails");
      const objectId = evaluated.result.objectId;
      if (!objectId) throw new Error("expression returned no RemoteObject ID");
      let heapSnapshotObjectId = "0", attempts = 0;
      for (; attempts < 20 && heapSnapshotObjectId === "0"; attempts++) {
        ({ heapSnapshotObjectId } = await cdp.send("HeapProfiler.getHeapObjectId", { objectId }));
        if (heapSnapshotObjectId === "0" && attempts < 19) await new Promise(resolve => setTimeout(resolve, 60));
      }
      if (typeof heapSnapshotObjectId !== "string" || !/^\d+$/.test(heapSnapshotObjectId) || heapSnapshotObjectId === "0") {
        throw new Error(`invalid heap object ID ${JSON.stringify(heapSnapshotObjectId)} after ${attempts} attempts`);
      }
      idResolutionAttempts.push({ cohort, attempts });
      return { cohort, heapObjectId: heapSnapshotObjectId };
    } catch (error) {
      const message = `${cohort}: ${String(error)}`;
      identityErrors.push(message);
      throw new Error(message);
    } finally {
      await cdp.send("Runtime.releaseObjectGroup", { objectGroup }).catch(() => undefined);
    }
  }

  async function settle(page: Page, route: typeof routes[number]) {
    const expected = new URL(appPath(route.path), baseURL);
    await expect.poll(() => new URL(page.url()).pathname).toBe(expected.pathname);
    await expect(page.locator("body")).toHaveAttribute("data-yvee-ready", "true");
    await expect(page.locator(".route-card h1, .dashboard-tab h1")).toHaveText(route.label);
    await expect(page.locator(`link[rel="stylesheet"][href$="${route.css}"]`)).toHaveCount(1);
    await expect(page.locator(".route-card, .dashboard-tab")).toHaveCount(1);
  }

  async function captureOutgoing(page: Page, cdp: CDPSession, route: typeof routes[number], cycle: number) {
    const captureIndex = await page.evaluate(({ routePath, cssPath }) => {
      const probe = (window as unknown as { __yveeIdentityProbe: Probe }).__yveeIdentityProbe;
      const root = document.querySelector(".route-card, .dashboard-tab");
      const stylesheet = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'))
        .find(link => new URL(link.href).pathname === cssPath);
      if (!root) throw new Error(`missing outgoing route root for ${routePath}`);
      if (!stylesheet) throw new Error(`missing exact outgoing route stylesheet ${cssPath}`);
      if (!root.isConnected || !stylesheet.isConnected) throw new Error("outgoing nodes must be connected at capture");
      const rootIndex = probe.nodes.push({ kind: "root", route: routePath, ref: new WeakRef(root) }) - 1;
      const stylesheetIndex = probe.nodes.push({ kind: "stylesheet", route: routePath, ref: new WeakRef(stylesheet) }) - 1;
      return { rootIndex, stylesheetIndex, cssHref: stylesheet.href };
    }, { routePath: route.path, cssPath: appPath(route.css) });
    const root = await capture(cdp, `globalThis.__yveeIdentityProbe.nodes[${captureIndex.rootIndex}].ref.deref()`, `route-root:${cycle}:${route.path}`);
    const stylesheet = await capture(cdp, `globalThis.__yveeIdentityProbe.nodes[${captureIndex.stylesheetIndex}].ref.deref()`, `route-stylesheet:${cycle}:${route.path}:${captureIndex.cssHref}`);
    return { root, stylesheet, indexes: captureIndex };
  }

  async function navigate(page: Page, route: typeof routes[number]) {
    await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: route.link, exact: true }).click();
    await settle(page, route);
  }

  async function verifyDetached(page: Page, previous: typeof routes[number], captureIndex: { rootIndex: number; stylesheetIndex: number }) {
    const state = await page.evaluate(({ previousPath, previousCss, rootIndex, stylesheetIndex }) => {
      const probe = (window as unknown as { __yveeIdentityProbe: Probe }).__yveeIdentityProbe;
      const root = probe.nodes[rootIndex]?.ref.deref();
      const stylesheet = probe.nodes[stylesheetIndex]?.ref.deref();
      const exactStylesheets = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'))
        .filter(link => new URL(link.href).pathname === previousCss);
      return {
        rootRoute: probe.nodes[rootIndex]?.route,
        stylesheetRoute: probe.nodes[stylesheetIndex]?.route,
        rootState: !root ? "weakref-cleared" : root.isConnected ? "still-connected" : "disconnected",
        stylesheetState: !stylesheet ? "weakref-cleared" : stylesheet.isConnected ? "still-connected" : "disconnected",
        oldRouteStylesheetsRemaining: exactStylesheets.length,
        nextRoute: location.pathname,
        previousPath,
      };
    }, { previousPath: appPath(previous.path), previousCss: appPath(previous.css), ...captureIndex });
    expect(state.rootRoute).toBe(previous.path);
    expect(state.stylesheetRoute).toBe(previous.path);
    expect(state.rootState, `Outgoing ${previous.path} root state: ${JSON.stringify(state)}`).not.toBe("still-connected");
    expect(state.stylesheetState, `Outgoing ${previous.path} stylesheet state: ${JSON.stringify(state)}`).not.toBe("still-connected");
    expect(state.oldRouteStylesheetsRemaining).toBe(0);
    return state;
  }

  async function installControls(page: Page) {
    await page.evaluate(() => {
      const positive = document.createElement("div");
      positive.id = "yvee-identity-positive-control";
      document.body.append(positive);
      (window as unknown as { __yveeIdentityPositive: Element }).__yveeIdentityPositive = positive;
      const negative = document.createElement("div");
      negative.id = "yvee-identity-negative-control";
      Object.assign(window, {
        __yveeIdentityNegativeProbe: new WeakRef(negative),
        __yveeIdentityNegativeStrong: negative,
      });
    });
  }

  async function takeCalibrationSnapshot(cdp: CDPSession) {
    const discardChunk = () => {};
    cdp.on("HeapProfiler.addHeapSnapshotChunk", discardChunk);
    try { await cdp.send("HeapProfiler.takeHeapSnapshot", { reportProgress: false }); }
    finally { cdp.off("HeapProfiler.addHeapSnapshotChunk", discardChunk); }
  }

  async function captureControls(page: Page, cdp: CDPSession, label: string) {
    const positive = await capture(cdp, "globalThis.__yveeIdentityPositive", `${label}:positive-control`);
    const negative = await capture(cdp, "globalThis.__yveeIdentityNegativeStrong", `${label}:negative-control`);
    await page.evaluate(() => { delete (window as unknown as { __yveeIdentityNegativeStrong?: Element }).__yveeIdentityNegativeStrong; });
    return { positive, negative };
  }

  // Both pages receive the same ID-tracking and control instrumentation. The idle page stays on Home.
  await Promise.all(pages.map(page => installControls(page)));
  await Promise.all(cdps.map(cdp => takeCalibrationSnapshot(cdp)));
  const controls = await Promise.all(pages.map((page, index) => captureControls(page, cdps[index]!, index === 0 ? "treatment" : "idle-control")));
  await navigate(treatment, routes[0]!);
  const treatmentIdentities: Identity[] = [], detachedChecks: unknown[] = [];
  const cohortCounts = Object.fromEntries(routes.map(route => [route.path, 0]));
  for (let cycle = 0; cycle < 100; cycle++) {
    const outgoing = routes[cycle % routes.length]!;
    const incoming = routes[(cycle + 1) % routes.length]!;
    const captured = await captureOutgoing(treatment, cdps[0]!, outgoing, cycle);
    treatmentIdentities.push(captured.root, captured.stylesheet);
    await navigate(treatment, incoming);
    detachedChecks.push(await verifyDetached(treatment, outgoing, captured.indexes));
    cohortCounts[outgoing.path] = (cohortCounts[outgoing.path] ?? 0) + 1;
  }

  async function postGcSnapshot(page: Page, cdp: CDPSession, label: string, ids: Identity[]) {
    for (let i = 0; i < 5; i++) {
      await cdp.send("HeapProfiler.collectGarbage");
      await page.evaluate(() => new Promise<void>(resolve => setTimeout(resolve, 0)));
    }
    const chunks: string[] = [], receive = (event: { chunk: string }) => chunks.push(event.chunk);
    cdp.on("HeapProfiler.addHeapSnapshotChunk", receive);
    try { await cdp.send("HeapProfiler.takeHeapSnapshot", { reportProgress: false }); }
    finally { cdp.off("HeapProfiler.addHeapSnapshotChunk", receive); }
    const json = chunks.join("");
    await testInfo.attach(`${label}.heapsnapshot`, { body: json, contentType: "application/json" });
    const namedIds = Object.fromEntries(ids.map((identity, index) => [`${index}:${identity.cohort}`, identity.heapObjectId]));
    return inspectSnapshot(json, namedIds);
  }

  const treatmentIds = [...treatmentIdentities, controls[0]!.positive, controls[0]!.negative];
  const controlIds = [controls[1]!.positive, controls[1]!.negative];
  const [treatmentSnapshot, controlSnapshot] = await Promise.all([
    postGcSnapshot(treatment, cdps[0]!, "treatment-post-gc", treatmentIds),
    postGcSnapshot(control, cdps[1]!, "idle-control-post-gc", controlIds),
  ]);
  const summarize = (identities: Identity[], results: ReturnType<typeof inspectSnapshot>) => identities.map((identity, index) => ({
    ...identity,
    snapshot: results[`${index}:${identity.cohort}`],
  }));
  const treatmentResults = summarize(treatmentIds, treatmentSnapshot), controlResults = summarize(controlIds, controlSnapshot);
  const resultFor = (results: ReturnType<typeof summarize>, cohort: string) => results.find(item => item.cohort === cohort)?.snapshot as { status?: string } | undefined;
  const controlsValidated = [
    resultFor(treatmentResults, "treatment:positive-control")?.status === "matched",
    resultFor(treatmentResults, "treatment:negative-control")?.status?.startsWith("ID absent") === true,
    resultFor(controlResults, "idle-control:positive-control")?.status === "matched",
    resultFor(controlResults, "idle-control:negative-control")?.status?.startsWith("ID absent") === true,
  ].every(Boolean);
  const report = {
    kind: "yvee-production-navigation-exact-heap-identities", testedSource, sourceHead, sourceStatus,
    browser: browserName, baseURL, basePath: configuredBase || "/", routeSet: routes.map(route => route.path),
    treatmentNavigations: 100, treatmentRouteCohortCounts: cohortCounts, idleControlNavigations: 0,
    controlsValidated, detachedChecks, idResolutionAttempts, cohorts: { treatment: treatmentResults, idleControl: controlResults },
    pageErrors: errors, failedRequests, identityErrors,
    limitations: "Heap snapshot node IDs are matched against nonzero IDs returned by CDP after HeapProfiler.startTrackingHeapObjects. A live connected positive control must match and a deliberately detached negative control must be absent in both pages or the diagnostic fails. Detached production identities may either match or be absent after GC. Weak references verify exact node disconnection before collection; snapshots can still alter measurement conditions. Exact identity survival does not establish source ownership of aggregate V8 InstructionStream growth.",
  };
  await testInfo.attach("production-navigation-identities.json", { body: JSON.stringify(report, null, 2), contentType: "application/json" });
  expect(identityErrors).toEqual([]);
  expect(controlsValidated).toBe(true);
  expect(errors).toEqual([]);
  expect(failedRequests).toEqual([]);
  expect(treatmentIdentities).toHaveLength(200);
  expect(cohortCounts).toEqual({ "/features": 25, "/studio": 25, "/metadata": 25, "/dashboard": 25 });
  for (const cdp of cdps) await cdp.detach();
});
