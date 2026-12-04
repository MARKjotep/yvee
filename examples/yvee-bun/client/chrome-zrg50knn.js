import {
  Derived
} from "./index-get9cqgg.js";
import {
  jsxDEV
} from "./index-6px7kb9b.js";

// examples/yvee-bun/views/dashboard/analytics/chrome.tsx
var tabs = [
  { id: "analytics/overview", label: "Overview" },
  { id: "analytics/retention", label: "Retention" }
];
var levelId = "analytics";
var defaultViewId = tabs[0].id;
function activeView(region) {
  return region === levelId ? defaultViewId : region;
}
function hrefFor(id) {
  return `/dashboard?${new URLSearchParams({ tab: id })}`;
}
function tabAttributes(page, tab) {
  return Promise.all([
    Derived([page.region], (region) => activeView(region) === tab.id ? "dashboard-subnav__tab dashboard-subnav__tab--active" : "dashboard-subnav__tab", { scope: page.resources }),
    Derived([page.region], (region) => activeView(region) === tab.id ? "page" : "false", { scope: page.resources })
  ]).then(([className, current]) => ({
    class: className,
    "aria-current": current
  }));
}
async function AnalyticsChrome({ page, outlet }) {
  const attributes = await Promise.all(tabs.map((tab) => tabAttributes(page, tab)));
  return /* @__PURE__ */ jsxDEV("div", {
    class: "dashboard-sublevel",
    children: [
      /* @__PURE__ */ jsxDEV("nav", {
        class: "dashboard-subnav",
        "aria-label": "Analytics",
        children: [
          /* @__PURE__ */ jsxDEV("p", {
            class: "dashboard-subnav__label",
            children: "Analytics"
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("ul", {
            class: "dashboard-subnav__tabs",
            children: tabs.map((tab, index) => {
              const attrs = attributes[index];
              return /* @__PURE__ */ jsxDEV("li", {
                children: /* @__PURE__ */ jsxDEV("a", {
                  class: attrs.class,
                  href: hrefFor(tab.id),
                  "aria-current": attrs["aria-current"],
                  children: tab.label
                }, undefined, false, undefined, this)
              }, tab.id, false, undefined, this);
            })
          }, undefined, false, undefined, this)
        ]
      }, undefined, true, undefined, this),
      /* @__PURE__ */ jsxDEV("div", {
        class: "dashboard-sublevel__panel",
        children: outlet
      }, undefined, false, undefined, this)
    ]
  }, undefined, true, undefined, this);
}
export {
  AnalyticsChrome as default
};
