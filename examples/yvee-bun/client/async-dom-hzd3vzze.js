import {
  dom
} from "./index-b73dg29f.js";

// examples/yvee-bun/views/async-dom.tsx
async function AsyncResult() {
  await new Promise((resolve) => setTimeout(resolve, 300));
  return /* @__PURE__ */ dom("p", {
    class: "async-result"
  }, "The async custom DOM component resolved.");
}
function AsyncDOMView() {
  return /* @__PURE__ */ dom("section", {
    class: "route-card"
  }, /* @__PURE__ */ dom("p", {
    class: "eyebrow"
  }, "Async custom DOM component"), /* @__PURE__ */ dom("h1", null, "Async DOM route"), /* @__PURE__ */ dom("p", null, "This child is an async function that returns a DOM node. Yvee waits for it during both server rendering and client navigation."), /* @__PURE__ */ dom("div", {
    class: "async-result-panel",
    "aria-live": "polite"
  }, /* @__PURE__ */ dom(AsyncResult, null)));
}
export {
  AsyncDOMView as default
};
