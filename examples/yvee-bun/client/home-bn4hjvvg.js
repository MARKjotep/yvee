import {
  jsxDEV
} from "./index-09vwjhdf.js";

// examples/yvee-bun/views/home.tsx
function HomeView() {
  return /* @__PURE__ */ jsxDEV("section", {
    class: "route-card home-card",
    children: [
      /* @__PURE__ */ jsxDEV("p", {
        class: "eyebrow",
        children: "Bun server · Yvee client"
      }, undefined, false, undefined, this),
      /* @__PURE__ */ jsxDEV("h1", {
        children: "Home route"
      }, undefined, false, undefined, this),
      /* @__PURE__ */ jsxDEV("p", {
        children: "This page view lives in its own TSX module. Its route imports this view and its stylesheet URL."
      }, undefined, false, undefined, this),
      /* @__PURE__ */ jsxDEV("a", {
        class: "route-link",
        href: "/features",
        children: "Open the features route"
      }, undefined, false, undefined, this)
    ]
  }, undefined, true, undefined, this);
}
export {
  HomeView as default
};
