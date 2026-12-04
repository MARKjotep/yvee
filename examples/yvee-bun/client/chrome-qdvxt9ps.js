import {
  Derived
} from "./index-kmdqm1fn.js";
import {
  dom
} from "./index-b73dg29f.js";

// examples/yvee-bun/views/dashboard/analytics/chrome.tsx
var tabs = [
  { id: "analytics/overview", label: "Overview" },
  { id: "analytics/retention", label: "Retention" }
];
var levelId = "analytics";
var defaultViewId = "analytics/overview";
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
  return /* @__PURE__ */ dom("div", {
    class: "dashboard-sublevel"
  }, /* @__PURE__ */ dom("nav", {
    class: "dashboard-subnav",
    "aria-label": "Analytics"
  }, /* @__PURE__ */ dom("p", {
    class: "dashboard-subnav__label"
  }, "Analytics"), /* @__PURE__ */ dom("ul", {
    class: "dashboard-subnav__tabs"
  }, tabs.map((tab, index) => {
    const attrs = attributes[index];
    return /* @__PURE__ */ dom("li", {
      key: tab.id
    }, /* @__PURE__ */ dom("a", {
      class: attrs.class,
      href: hrefFor(tab.id),
      "aria-current": attrs["aria-current"]
    }, tab.label));
  }))), /* @__PURE__ */ dom("div", {
    class: "dashboard-sublevel__panel"
  }, outlet));
}
export {
  AnalyticsChrome as default
};
