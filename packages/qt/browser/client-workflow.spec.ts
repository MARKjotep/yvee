import { expect, test } from "@playwright/test";
import type { $, $all, delegate, fadeIn, slideOut } from "../src/index.js";

type QtFixture = Window & {
  qt: { $: typeof $; $all: typeof $all; delegate: typeof delegate; fadeIn: typeof fadeIn; slideOut: typeof slideOut };
};

test("updates a scoped collection and handles newly inserted controls until teardown", async ({ page }) => {
  await page.goto("/sanitized-html");
  await expect(page.locator("html")).toHaveAttribute("data-ready", "yes");
  const result = await page.evaluate(() => {
    const { $, $all, delegate } = (window as unknown as QtFixture).qt;
    const host = document.querySelector("#host")!;
    const shadow = host.attachShadow({ mode: "open" });
    const first = document.createElement("button");
    first.textContent = "Initial";
    first.id = 'a"b\\c';
    first.className = "flag:x";
    shadow.append(first);

    const selection = $all("button", shadow).add("ready").attr("aria-pressed", false);
    const controller = new AbortController();
    const activated: string[] = [];
    delegate(shadow, "click", "button", (_event, match) => {
      activated.push(match.textContent ?? "");
    }, { signal: controller.signal });

    const later = document.createElement("button");
    const label = document.createElement("span");
    label.textContent = "Added later";
    later.append(label);
    shadow.append(later);
    label.click();
    controller.abort();
    first.click();

    return {
      selectionLength: selection.length,
      scopedMatches: $("button", shadow)?.all.length,
      objectMatch: $({ id: first.id, class: "flag:x" }, shadow)?.e === first,
      globalMatches: $all("button").length,
      firstReady: first.classList.contains("ready"),
      pressed: first.getAttribute("aria-pressed"),
      activated,
    };
  });
  expect(result).toEqual({
    selectionLength: 1,
    scopedMatches: 2,
    objectMatch: true,
    globalMatches: 0,
    firstReady: true,
    pressed: "false",
    activated: ["Added later"],
  });
});

test("plays a named fade with native browser animation", async ({ page }) => {
  await page.goto("/sanitized-html");
  await expect(page.locator("html")).toHaveAttribute("data-ready", "yes");
  const result = await page.evaluate(async () => {
    const { $, fadeIn } = (window as unknown as QtFixture).qt;
    const host = document.querySelector<HTMLDivElement>("#host")!;
    const wrapped = $(host);
    const returned = wrapped.animate(fadeIn(), { duration: 1000 });
    const animation = host.getAnimations()[0]!;
    const frames = (animation.effect as KeyframeEffect).getKeyframes();
    animation.finish();
    await animation.finished;
    return { chainable: returned === wrapped, opacity: frames.map(frame => frame.opacity) };
  });
  expect(result).toEqual({ chainable: true, opacity: ["0", "1"] });
});

test("slides out an element while preserving its existing transform", async ({ page }) => {
  await page.goto("/sanitized-html");
  await expect(page.locator("html")).toHaveAttribute("data-ready", "yes");
  const result = await page.evaluate(async () => {
    const { $, slideOut } = (window as unknown as QtFixture).qt;
    const host = document.querySelector<HTMLDivElement>("#host")!;
    host.style.transform = "scale(2)";
    const before = getComputedStyle(host).transform;
    const start = host.getBoundingClientRect().left;
    $(host).animate(slideOut("right", 24), { duration: 1000 });
    const animation = host.getAnimations()[0]!;
    animation.finish();
    await animation.finished;
    return { displacement: host.getBoundingClientRect().left - start, transformUnchanged: getComputedStyle(host).transform === before };
  });
  expect(result).toEqual({ displacement: 24, transformUnchanged: true });
});
