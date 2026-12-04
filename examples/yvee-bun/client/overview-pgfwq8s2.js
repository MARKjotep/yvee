import {
  jsxDEV
} from "./index-6px7kb9b.js";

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
  return /* @__PURE__ */ jsxDEV("article", {
    class: "dashboard-tab",
    children: [
      /* @__PURE__ */ jsxDEV("header", {
        class: "dashboard-tab__intro",
        children: [
          /* @__PURE__ */ jsxDEV("p", {
            class: "eyebrow",
            children: "Analytics · Overview"
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("h1", {
            children: "Traffic that pays attention."
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("p", {
            children: [
              "This panel is the analytics overview at",
              " ",
              /* @__PURE__ */ jsxDEV("code", {
                children: "/dashboard?tab=analytics%2Foverview"
              }, undefined, false, undefined, this),
              ". The level chrome renders the sub-nav and places this view below it."
            ]
          }, undefined, true, undefined, this)
        ]
      }, undefined, true, undefined, this),
      /* @__PURE__ */ jsxDEV("div", {
        class: "dashboard-stats",
        children: metrics.map((metric) => /* @__PURE__ */ jsxDEV("article", {
          class: "dashboard-stat",
          children: [
            /* @__PURE__ */ jsxDEV("p", {
              class: "dashboard-stat__label",
              children: metric.label
            }, undefined, false, undefined, this),
            /* @__PURE__ */ jsxDEV("strong", {
              children: metric.value
            }, undefined, false, undefined, this),
            /* @__PURE__ */ jsxDEV("small", {
              children: metric.note
            }, undefined, false, undefined, this)
          ]
        }, metric.label, true, undefined, this))
      }, undefined, false, undefined, this),
      /* @__PURE__ */ jsxDEV("section", {
        class: "dashboard-section",
        children: [
          /* @__PURE__ */ jsxDEV("p", {
            class: "eyebrow",
            children: "Last 7 days"
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("h2", {
            children: "Route loads"
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("div", {
            class: "dashboard-chart",
            role: "img",
            "aria-label": "Route loads for the last seven days, peaking on Friday",
            children: traffic.map((bar) => /* @__PURE__ */ jsxDEV("div", {
              class: "dashboard-chart__bar",
              children: [
                /* @__PURE__ */ jsxDEV("span", {
                  class: "dashboard-chart__fill",
                  style: { height: `${bar.value}%` }
                }, undefined, false, undefined, this),
                /* @__PURE__ */ jsxDEV("small", {
                  children: bar.day
                }, undefined, false, undefined, this)
              ]
            }, bar.day, true, undefined, this))
          }, undefined, false, undefined, this)
        ]
      }, undefined, true, undefined, this),
      /* @__PURE__ */ jsxDEV("section", {
        class: "dashboard-section",
        children: [
          /* @__PURE__ */ jsxDEV("p", {
            class: "eyebrow",
            children: "Most requested"
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("h2", {
            id: "top-routes-title",
            children: "Top routes"
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("p", {
            children: [
              "Scroll this table, switch tabs and come back: the region restores the offset from ",
              /* @__PURE__ */ jsxDEV("code", {
                children: "data-scroll-key"
              }, undefined, false, undefined, this),
              "."
            ]
          }, undefined, true, undefined, this),
          /* @__PURE__ */ jsxDEV("div", {
            class: "dashboard-scroll",
            "data-scroll-key": "analytics-route-table",
            tabindex: "0",
            "aria-labelledby": "top-routes-title",
            children: /* @__PURE__ */ jsxDEV("ul", {
              class: "dashboard-list",
              children: topRoutes.map((row) => /* @__PURE__ */ jsxDEV("li", {
                children: [
                  /* @__PURE__ */ jsxDEV("code", {
                    children: row.path
                  }, undefined, false, undefined, this),
                  /* @__PURE__ */ jsxDEV("span", {
                    children: [
                      row.loads,
                      " loads"
                    ]
                  }, undefined, true, undefined, this)
                ]
              }, row.path, true, undefined, this))
            }, undefined, false, undefined, this)
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("div", {
            class: "dashboard-links",
            children: /* @__PURE__ */ jsxDEV("a", {
              href: "/dashboard?tab=analytics/retention#fail",
              on: {
                click() {
                  window.__dashboardFailNextSwap = true;
                }
              },
              children: "Simulate a failed region swap"
            }, undefined, false, undefined, this)
          }, undefined, false, undefined, this)
        ]
      }, undefined, true, undefined, this)
    ]
  }, undefined, true, undefined, this);
}
export {
  DashboardAnalyticsOverviewView as default
};
