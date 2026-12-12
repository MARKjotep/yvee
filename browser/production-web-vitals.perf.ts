import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const playwrightVersion = JSON.parse(
  readFileSync(new URL("../node_modules/@playwright/test/package.json", import.meta.url), "utf8"),
).version as string;

test("production task list records desktop Web Vitals observations", async ({ page, browser, baseURL }, testInfo) => {
  await page.addInitScript(() => {
    type VitalEntry = {
      name: string;
      startTime: number;
      duration: number;
      value?: number;
      hadRecentInput?: boolean;
      interactionId?: number;
    };
    type ObserverResult = { supported: boolean; observing: boolean; entries: VitalEntry[]; error?: string };

    const supportedTypes = PerformanceObserver.supportedEntryTypes ?? [];
    const observers: Record<string, ObserverResult> = {};
    const addObserver = (type: string, options: PerformanceObserverInit = {}) => {
      const result: ObserverResult = {
        supported: supportedTypes.includes(type),
        observing: false,
        entries: [],
      };
      observers[type] = result;
      if (!result.supported) return;

      try {
        const observer = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            const candidate = entry as PerformanceEntry & {
              value?: number;
              hadRecentInput?: boolean;
              interactionId?: number;
            };
            result.entries.push({
              name: candidate.name,
              startTime: candidate.startTime,
              duration: candidate.duration,
              ...(candidate.value === undefined ? {} : { value: candidate.value }),
              ...(candidate.hadRecentInput === undefined ? {} : { hadRecentInput: candidate.hadRecentInput }),
              ...(candidate.interactionId === undefined ? {} : { interactionId: candidate.interactionId }),
            });
          }
        });
        observer.observe({ type, buffered: true, ...options });
        result.observing = true;
      } catch (error) {
        result.error = String(error);
      }
    };

    addObserver("largest-contentful-paint");
    addObserver("layout-shift");
    // Keep Event Timing entries raw and derive only the page visit's lab INP
    // below. This is not a field RUM value or a population percentile.
    addObserver("event", { durationThreshold: 16 });
    addObserver("first-input");

    (window as Window & { __yveeVitals?: { observers: Record<string, ObserverResult> } }).__yveeVitals = { observers };
  });

  const taskURL = new URL("tasks", baseURL);
  const response = await page.goto(taskURL.href);
  expect(response?.status()).toBe(200);
  await expect(page.locator("body")).toHaveAttribute("data-yvee-ready", "true");
  await expect(page.getByRole("heading", { name: "Task list" })).toBeVisible();
  await expect(page.getByText("Prepare release notes")).toBeVisible();

  const complete = page.getByRole("button", { name: "Mark complete" });
  await complete.click();
  await expect(page.getByRole("button", { name: "Completed" })).toHaveAttribute("aria-pressed", "true");
  await page.waitForTimeout(250);

  const observations = await page.evaluate(() => {
    const state = (window as Window & {
      __yveeVitals?: { observers: Record<string, { supported: boolean; observing: boolean; entries: unknown[]; error?: string }> };
    }).__yveeVitals;
    const observers = state?.observers ?? {};
    const lcp = observers["largest-contentful-paint"];
    const shifts = observers["layout-shift"];
    const eventTiming = observers.event;
    const firstInput = observers["first-input"];
    const interactionDurations = new Map<number, number>();
    for (const entry of eventTiming?.entries ?? []) {
      if (entry.interactionId === undefined || entry.interactionId <= 0) continue;
      interactionDurations.set(
        entry.interactionId,
        Math.max(interactionDurations.get(entry.interactionId) ?? 0, entry.duration),
      );
    }
    const labInp = interactionDurations.size
      ? Math.max(...interactionDurations.values())
      : null;

    return {
      lcp: {
        supported: lcp?.supported ?? false,
        observing: lcp?.observing ?? false,
        value: lcp?.entries.length ? (lcp.entries.at(-1) as { startTime: number }).startTime : null,
        entries: lcp?.entries ?? [],
        error: lcp?.error ?? null,
      },
      cls: {
        supported: shifts?.supported ?? false,
        observing: shifts?.observing ?? false,
        value: shifts?.observing
          ? shifts.entries.reduce((sum, entry) => {
              const shift = entry as { value?: number; hadRecentInput?: boolean };
              return sum + (shift.hadRecentInput ? 0 : shift.value ?? 0);
            }, 0)
          : null,
        entries: shifts?.entries ?? [],
        error: shifts?.error ?? null,
      },
      inp: {
        supported: eventTiming?.supported ?? false,
        observing: eventTiming?.observing ?? false,
        value: labInp,
        interactionCount: interactionDurations.size,
        reason: labInp === null
          ? "Unavailable: Event Timing produced no interaction entries for this visit."
          : "Single-visit lab INP: longest observed interaction duration; not field RUM or a population percentile.",
        eventTimingEntries: eventTiming?.entries ?? [],
        firstInputEntries: firstInput?.entries ?? [],
        firstInputSupported: firstInput?.supported ?? false,
        firstInputObserving: firstInput?.observing ?? false,
        errors: [eventTiming?.error, firstInput?.error].filter(Boolean),
      },
    };
  });

  const report = {
    kind: "yvee-production-web-vitals-sample",
    route: taskURL.pathname,
    build: "production (YVEE_BUN_PRODUCTION=1)",
    scope: "desktop browser context; mobile and low-resource-device behavior are out of scope",
    context: {
      browserName: testInfo.project.name,
      browserVersion: browser.version(),
      playwrightVersion,
      userAgent: await page.evaluate(() => navigator.userAgent),
      viewport: page.viewportSize(),
      baseURL,
      interaction: "Click Mark complete; verify Completed with aria-pressed=true",
    },
    metrics: observations,
  };

  console.log(`[web-vitals-sample] ${JSON.stringify(report)}`);
  expect(observations.lcp.observing || !observations.lcp.supported).toBe(true);
  expect(observations.cls.observing || !observations.cls.supported).toBe(true);
  if (testInfo.project.name === "chromium") {
    expect(observations.inp.value).toBeGreaterThan(0);
    expect(observations.inp.interactionCount).toBeGreaterThan(0);
  }
});
