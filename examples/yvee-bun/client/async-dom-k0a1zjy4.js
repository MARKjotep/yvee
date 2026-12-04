import {
  jsxDEV
} from "./index-aemcf862.js";

// examples/yvee-bun/views/async-dom.tsx
async function AsyncResult() {
  await new Promise((resolve) => setTimeout(resolve, 300));
  return /* @__PURE__ */ jsxDEV("p", {
    class: "async-result",
    children: "The async custom DOM component resolved."
  }, undefined, false, undefined, this);
}
function AsyncDOMView() {
  return /* @__PURE__ */ jsxDEV("section", {
    class: "route-card",
    children: [
      /* @__PURE__ */ jsxDEV("p", {
        class: "eyebrow",
        children: "Async custom DOM component"
      }, undefined, false, undefined, this),
      /* @__PURE__ */ jsxDEV("h1", {
        children: "Async DOM route"
      }, undefined, false, undefined, this),
      /* @__PURE__ */ jsxDEV("p", {
        children: "This child is an async function that returns a DOM node. Yvee waits for it during both server rendering and client navigation."
      }, undefined, false, undefined, this),
      /* @__PURE__ */ jsxDEV("div", {
        class: "async-result-panel",
        "aria-live": "polite",
        children: /* @__PURE__ */ jsxDEV(AsyncResult, {}, undefined, false, undefined, this)
      }, undefined, false, undefined, this)
    ]
  }, undefined, true, undefined, this);
}
export {
  AsyncDOMView as default
};
