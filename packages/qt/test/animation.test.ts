import { expect, it } from "bun:test";
import { $, fadeIn, fadeOut, popIn, pulse, slideIn, slideOut, spin } from "../src/index.js";

it("plays a named preset through native animation and stays chainable", async () => {
  const animation = {} as Animation;
  Object.defineProperty(animation, "finished", { value: Promise.resolve(animation) });
  const calls: unknown[] = [];
  const node = Object.assign(new EventTarget(), {
    animate(keyframes: Keyframe[], options: KeyframeAnimationOptions) {
      calls.push({ keyframes, options });
      return animation;
    },
  });
  const element = $(node as unknown as HTMLDivElement);
  const completed: Animation[] = [];
  expect(element.animate(fadeIn(), { duration: 120 }, result => completed.push(result))).toBe(element);
  await animation.finished;
  expect(calls).toEqual([{
    keyframes: [{ opacity: 0 }, { opacity: 1 }],
    options: { duration: 120, easing: "ease", fill: "forwards" },
  }]);
  expect(completed).toEqual([animation]);
});

it("produces fresh keyframes for entrances, exits, and loading indicators", () => {
  expect(fadeIn()).not.toBe(fadeIn());
  expect(fadeOut()).toEqual([{ opacity: 1 }, { opacity: 0 }]);
  expect(slideIn("up", 12)).toEqual([{ translate: "0 12px" }, { translate: "0 0" }]);
  expect(slideOut("right", 24)).toEqual([{ translate: "0 0" }, { translate: "24px 0" }]);
  expect(popIn(0.9)).toEqual([{ opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1 }]);
  expect(pulse(0.6)).toEqual([{ opacity: 1 }, { opacity: 0.6 }, { opacity: 1 }]);
  expect(spin()).toEqual([{ rotate: "0deg" }, { rotate: "360deg" }]);
});
