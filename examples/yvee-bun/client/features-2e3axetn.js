import {
  jsxDEV,
  Fragment
} from "./index-sgfh84mc.js";

// examples/yvee-bun/views/features.tsx
var head = ({ page }) => /* @__PURE__ */ jsxDEV(Fragment, {
  children: [
    /* @__PURE__ */ jsxDEV("title", {
      children: page.title
    }, undefined, false, undefined, this),
    /* @__PURE__ */ jsxDEV("meta", {
      name: "description",
      content: page.description
    }, undefined, false, undefined, this),
    /* @__PURE__ */ jsxDEV("link", {
      rel: "stylesheet",
      href: "/styles/features.css"
    }, undefined, false, undefined, this)
  ]
}, undefined, true, undefined, this);
function FeaturesView({ page }) {
  const { ctr, title, description } = page;
  return /* @__PURE__ */ jsxDEV("section", {
    class: "route-card features-card",
    children: [
      /* @__PURE__ */ jsxDEV("p", {
        class: "eyebrow",
        children: "Route-specific stylesheet"
      }, undefined, false, undefined, this),
      /* @__PURE__ */ jsxDEV("h1", {
        children: "Features route"
      }, undefined, false, undefined, this),
      /* @__PURE__ */ jsxDEV("p", {
        children: "The page imported this view and its stylesheet URL. Yvee should remove the home link and attach this route's CSS link."
      }, undefined, false, undefined, this),
      /* @__PURE__ */ jsxDEV("a", {
        class: "route-link",
        href: "/",
        children: "Return home"
      }, undefined, false, undefined, this),
      /* @__PURE__ */ jsxDEV("button", {
        on: {
          click() {
            ctr.value++;
            title.value = `Features · ${ctr.value} interactions`;
            description.value = `The head description updated with ${ctr.value} interaction${ctr.value === 1 ? "" : "s"}.`;
          }
        },
        children: [
          ctr,
          "k"
        ]
      }, undefined, true, undefined, this)
    ]
  }, undefined, true, undefined, this);
}
export {
  FeaturesView as default,
  head
};
