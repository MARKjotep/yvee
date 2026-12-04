import {
  dom
} from "./index-xv9qa2x4.js";

// examples/yvee-bun/views/dashboard/shell.tsx
var tabs = [
  { href: "/dashboard", label: "Overview", hint: "Start here" },
  { href: "/dashboard/analytics", label: "Analytics", hint: "Traffic & usage" },
  { href: "/dashboard/settings", label: "Settings", hint: "Workspace" }
];
var anchors = [
  { href: "/dashboard#getting-started", label: "Getting started" },
  { href: "/dashboard#quick-links", label: "Quick links" },
  { href: "/dashboard#notes", label: "Notes" }
];
function DashboardShell({ page }, ...children) {
  const path = page.url.path;
  return /* @__PURE__ */ dom("div", {
    class: "dashboard-layout"
  }, /* @__PURE__ */ dom("aside", {
    class: "dashboard-sidebar"
  }, /* @__PURE__ */ dom("nav", {
    class: "dashboard-nav",
    "aria-label": "Dashboard"
  }, /* @__PURE__ */ dom("div", {
    class: "dashboard-brand"
  }, /* @__PURE__ */ dom("span", {
    class: "dashboard-brand__mark",
    "aria-hidden": "true"
  }, "Y"), /* @__PURE__ */ dom("span", null, /* @__PURE__ */ dom("strong", null, "Yvee Workspace"), /* @__PURE__ */ dom("small", null, "Operations demo"))), /* @__PURE__ */ dom("p", {
    class: "dashboard-nav__label"
  }, "Tabs"), /* @__PURE__ */ dom("ul", {
    class: "dashboard-nav__tabs"
  }, tabs.map((tab) => /* @__PURE__ */ dom("li", {
    key: tab.href
  }, /* @__PURE__ */ dom("a", {
    class: path === tab.href ? "dashboard-nav__tab dashboard-nav__tab--active" : "dashboard-nav__tab",
    href: tab.href,
    "aria-current": path === tab.href ? "page" : undefined
  }, /* @__PURE__ */ dom("span", null, tab.label), /* @__PURE__ */ dom("small", null, tab.hint))))), /* @__PURE__ */ dom("p", {
    class: "dashboard-nav__label"
  }, "On this page"), /* @__PURE__ */ dom("div", {
    class: "dashboard-nav__anchors"
  }, anchors.map((anchor) => /* @__PURE__ */ dom("a", {
    href: anchor.href,
    key: anchor.href
  }, anchor.label)))), /* @__PURE__ */ dom("p", {
    class: "dashboard-sidebar__note"
  }, "The sidebar lives in the shared shell. Each tab swaps only the panel on the right.")), /* @__PURE__ */ dom("main", {
    class: "dashboard-panel"
  }, children));
}

export { DashboardShell };
