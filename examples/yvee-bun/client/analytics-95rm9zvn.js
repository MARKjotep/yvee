import {
  DashboardShell
} from "./index-s91c35j9.js";
import {
  dom
} from "./index-xv9qa2x4.js";

// examples/yvee-bun/views/dashboard/analytics.tsx
var metrics = [
  { label: "Page views", value: "12,480", note: "+18% · last 30 days" },
  { label: "Route loads", value: "3,214", note: "+9% · last 30 days" },
  { label: "Hydration time", value: "84 ms", note: "12% faster · last 30 days" }
];
var traffic = [
  { day: "Mon", value: 48 },
  { day: "Tue", value: 62 },
  { day: "Wed", value: 55 },
  { day: "Thu", value: 78 },
  { day: "Fri", value: 92 },
  { day: "Sat", value: 41 },
  { day: "Sun", value: 34 }
];
var topRoutes = [
  { path: "/dashboard", loads: "1,204" },
  { path: "/features", loads: "986" },
  { path: "/studio", loads: "742" },
  { path: "/dashboard/analytics", loads: "531" }
];
function DashboardAnalyticsView({ page }) {
  return /* @__PURE__ */ dom(DashboardShell, {
    page
  }, /* @__PURE__ */ dom("article", {
    class: "dashboard-tab"
  }, /* @__PURE__ */ dom("header", {
    class: "dashboard-tab__intro"
  }, /* @__PURE__ */ dom("p", {
    class: "eyebrow"
  }, "Analytics"), /* @__PURE__ */ dom("h1", null, "Traffic that pays attention."), /* @__PURE__ */ dom("p", null, "This tab is the ", /* @__PURE__ */ dom("code", null, "/dashboard/analytics"), " route. It reuses the same shell and swaps only the panel.")), /* @__PURE__ */ dom("div", {
    class: "dashboard-stats"
  }, metrics.map((metric) => /* @__PURE__ */ dom("article", {
    class: "dashboard-stat",
    key: metric.label
  }, /* @__PURE__ */ dom("p", {
    class: "dashboard-stat__label"
  }, metric.label), /* @__PURE__ */ dom("strong", null, metric.value), /* @__PURE__ */ dom("small", null, metric.note)))), /* @__PURE__ */ dom("section", {
    class: "dashboard-section"
  }, /* @__PURE__ */ dom("p", {
    class: "eyebrow"
  }, "Last 7 days"), /* @__PURE__ */ dom("h2", null, "Route loads"), /* @__PURE__ */ dom("div", {
    class: "dashboard-chart",
    role: "img",
    "aria-label": "Route loads for the last seven days, peaking on Friday"
  }, traffic.map((bar) => /* @__PURE__ */ dom("div", {
    class: "dashboard-chart__bar",
    key: bar.day
  }, /* @__PURE__ */ dom("span", {
    class: "dashboard-chart__fill",
    style: { height: `${bar.value}%` }
  }), /* @__PURE__ */ dom("small", null, bar.day))))), /* @__PURE__ */ dom("section", {
    class: "dashboard-section"
  }, /* @__PURE__ */ dom("p", {
    class: "eyebrow"
  }, "Most requested"), /* @__PURE__ */ dom("h2", null, "Top routes"), /* @__PURE__ */ dom("ul", {
    class: "dashboard-list"
  }, topRoutes.map((row) => /* @__PURE__ */ dom("li", {
    key: row.path
  }, /* @__PURE__ */ dom("code", null, row.path), /* @__PURE__ */ dom("span", null, row.loads, " loads")))))));
}
export {
  DashboardAnalyticsView as default
};
