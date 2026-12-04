import {
  dom
} from "./index-ahf9jct8.js";

// examples/yvee-bun/views/dashboard/analytics/overview.tsx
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
  { path: "/dashboard?tab=analytics%2Foverview", loads: "531" },
  { path: "/dashboard?tab=settings", loads: "488" },
  { path: "/chat", loads: "402" },
  { path: "/docs/routing", loads: "377" },
  { path: "/docs/regions", loads: "351" },
  { path: "/docs/streaming", loads: "318" },
  { path: "/docs/head", loads: "295" },
  { path: "/", loads: "264" },
  { path: "/docs/forms", loads: "231" },
  { path: "/docs/resources", loads: "207" },
  { path: "/docs/sockets", loads: "182" }
];
function DashboardAnalyticsOverviewView() {
  return /* @__PURE__ */ dom("article", {
    class: "dashboard-tab"
  }, /* @__PURE__ */ dom("header", {
    class: "dashboard-tab__intro"
  }, /* @__PURE__ */ dom("p", {
    class: "eyebrow"
  }, "Analytics · Overview"), /* @__PURE__ */ dom("h1", null, "Traffic that pays attention."), /* @__PURE__ */ dom("p", null, "This panel is the analytics overview at", " ", /* @__PURE__ */ dom("code", null, "/dashboard?tab=analytics%2Foverview"), ". The level chrome renders the sub-nav and places this view below it.")), /* @__PURE__ */ dom("div", {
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
  }, "Most requested"), /* @__PURE__ */ dom("h2", null, "Top routes"), /* @__PURE__ */ dom("p", null, "Scroll this table, switch tabs and come back: the region restores the offset from ", /* @__PURE__ */ dom("code", null, "data-scroll-key"), "."), /* @__PURE__ */ dom("div", {
    class: "dashboard-scroll",
    "data-scroll-key": "analytics-route-table"
  }, /* @__PURE__ */ dom("ul", {
    class: "dashboard-list"
  }, topRoutes.map((row) => /* @__PURE__ */ dom("li", {
    key: row.path
  }, /* @__PURE__ */ dom("code", null, row.path), /* @__PURE__ */ dom("span", null, row.loads, " loads"))))), /* @__PURE__ */ dom("div", {
    class: "dashboard-links"
  }, /* @__PURE__ */ dom("a", {
    href: "/dashboard?tab=analytics/retention#fail",
    on: {
      click() {
        window.__dashboardFailNextSwap = true;
      }
    }
  }, "Simulate a failed region swap"))));
}
export {
  DashboardAnalyticsOverviewView as default
};
