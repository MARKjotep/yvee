import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { brotliCompressSync, constants, gzipSync } from "node:zlib";
import { chromium, type Page } from "@playwright/test";
import { readGeneration } from "./packed-baseline/browser";

type Kind = "html" | "js" | "css";
type Encoding = "br" | "gzip" | "identity";
type Generation = Awaited<ReturnType<typeof readGeneration>>;
type Resource = { url: string; kind: Kind; encoding: Encoding; encoded: number; decoded: number };

export function encodeBody(bytes: Buffer, accept: string | null) {
  const qualities = new Map<string, number>();
  for (const value of (accept ?? "").split(",")) {
    const [name, ...parameters] = value.trim().toLowerCase().split(";");
    if (!name) continue;
    const q = parameters.map(p => p.trim()).find(p => p.startsWith("q="));
    const quality = q === undefined ? 1 : Number(q.slice(2));
    if (Number.isFinite(quality) && quality >= 0 && quality <= 1) qualities.set(name, quality);
  }
  const br = qualities.get("br") ?? qualities.get("*") ?? 0;
  const gzip = qualities.get("gzip") ?? qualities.get("*") ?? 0;
  if (br > 0 && br >= gzip) {
    return { encoding: "br" as const, body: brotliCompressSync(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } }) };
  }
  if (gzip > 0) return { encoding: "gzip" as const, body: gzipSync(bytes, { level: 9 }) };
  return { encoding: "identity" as const, body: bytes };
}

/** Keep traffic and unique footprint separate; retries still cost transferred bytes. */
export function traffic(resources: readonly Resource[]) {
  const counts = { html: 0, js: 0, css: 0 };
  const encoded = { html: 0, js: 0, css: 0 };
  const decoded = { html: 0, js: 0, css: 0 };
  const urls = new Set<string>();
  for (const resource of resources) {
    counts[resource.kind]++;
    encoded[resource.kind] += resource.encoded;
    decoded[resource.kind] += resource.decoded;
    urls.add(resource.url);
  }
  return { counts, encoded, decoded, uniqueUrls: [...urls].sort() };
}

async function waitForPaint(page: Page, heading: string, query: string, minimumCount = 0) {
  await page.getByRole("heading", { name: heading, exact: true }).waitFor();
  await page.getByRole("button", { name: "Count: " + minimumCount, exact: true }).waitFor();
  await page.waitForFunction(q => new URL(location.href).search === q, query);
  return page.evaluate(async () => {
    await new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done())));
    const node = document.querySelector(".probe");
    if (!node) throw new Error("Fixture view did not paint");
    return {
      nowMs: performance.now(),
      bodyColor: getComputedStyle(node).color,
      viewportScroll: window.scrollY,
      focused: document.activeElement?.tagName ?? null,
      perf: performance.getEntriesByType("resource").map(entry => {
        const e = entry as PerformanceResourceTiming;
        const u = new URL(e.name);
        return {
          url: u.pathname + u.search, encoded: e.encodedBodySize, decoded: e.decodedBodySize,
          transfer: e.transferSize, durationMs: e.duration, type: e.initiatorType,
        };
      }),
      layoutShift: (globalThis as typeof globalThis & { __yveeShift?: number }).__yveeShift ?? null,
    };
  });
}

/** Local-only browser diagnostic for an already installed and built T913 fixture. */
export async function tracePackedRoute(generation: Generation) {
  const { assets, entry, prefix } = generation;
  const path = prefix + "/nested/deep";
  const renderer = (await import(pathToFileURL(generation.renderer).href)).default;
  const observed: Resource[] = [];
  const server = Bun.serve({
    hostname: "127.0.0.1", port: 0,
    async fetch(req) {
      const url = new URL(req.url);
      const file = assets.get(url.pathname);
      let raw: Buffer, kind: Kind, status = 200;
      if (file) {
        raw = file;
        kind = url.pathname.endsWith(".js") ? "js" : "css";
      } else if (url.pathname === path) {
        const result = await renderer.withStatus({ url: req.url, signal: req.signal });
        raw = Buffer.from(result.html);
        kind = "html";
        status = result.status;
      } else {
        return new Response(null, { status: 404 });
      }
      const coded = encodeBody(raw, req.headers.get("accept-encoding"));
      observed.push({ url: url.pathname + url.search, kind, encoding: coded.encoding, encoded: coded.body.length, decoded: raw.length });
      const headers = new Headers({
        "content-type": { css: "text/css", js: "text/javascript", html: "text/html; charset=utf-8" }[kind],
        "vary": "Accept-Encoding",
        "cache-control": kind === "html" || url.pathname === entry ? "no-store" : "public, max-age=3600",
      });
      if (coded.encoding !== "identity") headers.set("content-encoding", coded.encoding);
      return new Response(new Uint8Array(coded.body), { headers, status });
    },
  });
  try {
    const browser = await chromium.launch({ args: [
      "--disable-background-networking", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
    ] });
    try {
      const context = await browser.newContext({ serviceWorkers: "block" });
      await context.addInitScript(() => {
        if (!PerformanceObserver.supportedEntryTypes.includes("layout-shift")) return;
        const state = globalThis as typeof globalThis & { __yveeShift?: number };
        state.__yveeShift = 0;
        new PerformanceObserver(list => {
          for (const entry of list.getEntries()) {
            const shift = entry as PerformanceEntry & { value: number; hadRecentInput: boolean };
            if (!shift.hadRecentInput) state.__yveeShift = (state.__yveeShift ?? 0) + shift.value;
          }
        }).observe({ type: "layout-shift", buffered: true });
      });
      const page = await context.newPage();
      const errors: string[] = [];
      page.on("pageerror", error => errors.push(error.message));
      page.on("request", request => {
        if (new URL(request.url()).origin !== server.url.origin) errors.push("Off-origin fixture request");
      });
      const steps: { name: string; browser: Awaited<ReturnType<typeof waitForPaint>>; transferred: Resource[]; traffic: ReturnType<typeof traffic> }[] = [];
      let previous = 0;
      const capture = async (name: string, heading: string, query: string, count = 0) => {
        const browser = await waitForPaint(page, heading, query, count);
        assert.equal(browser.bodyColor, "rgb(21, 72, 108)", name + ": first stable frame is styled");
        const transferred = observed.slice(previous);
        previous = observed.length;
        steps.push({ name, browser, transferred, traffic: traffic(transferred) });
      };
      await page.goto(server.url.origin + path, { waitUntil: "domcontentloaded" });
      await page.locator('body[data-yvee-ready="true"]').waitFor();
      await page.getByRole("button", { name: "Count: 0" }).click();
      await capture("cold-hydrated", "First region", "", 1);
      assert.ok(observed.some(resource => resource.url === entry && resource.kind === "js"));
      assert.equal(traffic(observed).counts.css, 2);
      await page.getByRole("link", { name: "Switch region" }).click();
      await capture("first-region-navigation", "Second region", "?tab=details", 1);
      await page.goBack();
      await capture("back", "First region", "", 1);
      await page.goForward();
      await capture("forward", "Second region", "?tab=details", 1);
      await page.goBack();
      await page.getByRole("link", { name: "Switch region" }).click();
      await capture("region-revisit", "Second region", "?tab=details", 1);
      assert.deepEqual(errors, []);
      return {
        browser: browser.version(),
        notes: "Server encoded/decoded payloads and browser Resource Timing are separate. Clock includes the fixture proof click; single-run diagnostics are not timing budgets. Both regions are same-document navigations.",
        steps,
      };
    } finally { await browser.close(); }
  } finally { await server.stop(true); }
}

if (import.meta.main) {
  const [output, mode, base] = Bun.argv.slice(2);
  if (!output || (mode !== "split" && mode !== "mirrored-universal") || (base !== "/" && base !== "/portal")) {
    throw new Error("Usage: bun scripts/packed-route-trace.ts <generated-output> <split|mirrored-universal> </|/portal>");
  }
  const result = await tracePackedRoute(await readGeneration(output, mode, base));
  console.log(JSON.stringify(result, null, 2));
}
