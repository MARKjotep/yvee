import { $, delegate, fadeIn, slideIn, type SlideDirection } from "@yvee/qt";
import { spin } from "@yvee/qt/animation";

const div = document.createElement("div");
$(div).animate(fadeIn(), { duration: 150 }, animation => animation.cancel());
const direction: SlideDirection = "left";
$(div).animate(slideIn(direction, 12)).animate({ opacity: [0, 1] });
div.animate(spin(), { iterations: Infinity });

const controller = new AbortController();
const stop = delegate(div, "click", "button", (event, target) => {
  const x: number = event.clientX;
  target.setAttribute("data-click-x", String(x));
}, { signal: controller.signal });
stop();
