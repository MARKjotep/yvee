import {
  jsxDEV
} from "./index-09vwjhdf.js";

// examples/yvee-bun/views/dashboard/analytics/retention.tsx
var metrics = [
  { label: "Day-1 retention", value: "46%", note: "+5 pts · last 90 days" },
  { label: "Week-4 retention", value: "31%", note: "+2 pts · last 90 days" },
  { label: "Monthly churn", value: "2.1%", note: "-0.4 pts · last 90 days" }
];
var cohorts = [
  { name: "January · self-serve", detail: "46% day-1 return" },
  { name: "February · team plan", detail: "39% week-4 return" },
  { name: "March · API-first", detail: "31% week-4 return" },
  { name: "April · invited teams", detail: "34% week-4 return" }
];
function hrefFor(id) {
  return `/dashboard?${new URLSearchParams({ tab: id })}`;
}
function DashboardAnalyticsRetentionView({ cache }) {
  if (typeof document !== "undefined") {
    const state = window;
    const requested = state.__dashboardFailNextSwap === true;
    state.__dashboardFailNextSwap = false;
    if (requested && (new URLSearchParams(document.location.search).get("fail") === "1" || document.location.hash === "#fail")) {
      throw new Error("Simulated region swap failure.");
    }
  }
  const draft = cache.get()?.draft ?? "";
  return /* @__PURE__ */ jsxDEV("article", {
    class: "dashboard-tab",
    children: [
      /* @__PURE__ */ jsxDEV("header", {
        class: "dashboard-tab__intro",
        children: [
          /* @__PURE__ */ jsxDEV("p", {
            class: "eyebrow",
            children: "Analytics · Retention"
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("h1", {
            children: "Cohorts that stick around."
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("p", {
            children: [
              "This panel is the retention view at",
              " ",
              /* @__PURE__ */ jsxDEV("code", {
                children: "/dashboard?tab=analytics%2Fretention"
              }, undefined, false, undefined, this),
              ". It shares the Analytics chrome and swaps only the leaf below the sub-nav."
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
            children: "Recent cohorts"
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("h2", {
            children: "Returning teams"
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("p", {
            children: "Each cohort keeps its own return window, so a single drop-off does not hide the teams that come back."
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("ul", {
            class: "dashboard-list",
            children: cohorts.map((cohort) => /* @__PURE__ */ jsxDEV("li", {
              children: [
                /* @__PURE__ */ jsxDEV("code", {
                  children: cohort.name
                }, undefined, false, undefined, this),
                /* @__PURE__ */ jsxDEV("span", {
                  children: cohort.detail
                }, undefined, false, undefined, this)
              ]
            }, cohort.name, true, undefined, this))
          }, undefined, false, undefined, this)
        ]
      }, undefined, true, undefined, this),
      /* @__PURE__ */ jsxDEV("section", {
        class: "dashboard-section",
        children: [
          /* @__PURE__ */ jsxDEV("p", {
            class: "eyebrow",
            children: "Keep-state"
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("h2", {
            children: "Draft cohort note"
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("p", {
            children: [
              "This draft is kept in the region cache with ",
              /* @__PURE__ */ jsxDEV("code", {
                children: "keepAlive"
              }, undefined, false, undefined, this),
              ". Switch to Overview and back, or leave Analytics and return: the draft is still here because state is cached per composite region id."
            ]
          }, undefined, true, undefined, this),
          /* @__PURE__ */ jsxDEV("label", {
            children: [
              /* @__PURE__ */ jsxDEV("span", {
                children: "Draft cohort note"
              }, undefined, false, undefined, this),
              /* @__PURE__ */ jsxDEV("textarea", {
                name: "draft",
                rows: 3,
                placeholder: "Write a note, switch views, then come back.",
                style: { display: "block", width: "100%", marginTop: ".4rem" },
                on: {
                  input(event) {
                    const value = event.currentTarget.value;
                    cache.set({ draft: value });
                  }
                },
                children: draft
              }, undefined, false, undefined, this)
            ]
          }, undefined, true, undefined, this),
          /* @__PURE__ */ jsxDEV("p", {
            class: "dashboard-note",
            children: [
              "The draft survives Analytics → Overview → Analytics because",
              /* @__PURE__ */ jsxDEV("code", {
                children: "keepAlive"
              }, undefined, false, undefined, this),
              " retains it under",
              " ",
              /* @__PURE__ */ jsxDEV("code", {
                children: "analytics/retention"
              }, undefined, false, undefined, this),
              ", not under the outer Analytics id."
            ]
          }, undefined, true, undefined, this)
        ]
      }, undefined, true, undefined, this),
      /* @__PURE__ */ jsxDEV("section", {
        class: "dashboard-section",
        children: [
          /* @__PURE__ */ jsxDEV("p", {
            class: "eyebrow",
            children: "Next step"
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("h2", {
            children: "Compare the inner views"
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("p", {
            children: "The Analytics sub-nav swaps leaves in place; the outer sidebar still treats the whole Analytics subtree as one active tab."
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("div", {
            class: "dashboard-links",
            children: [
              /* @__PURE__ */ jsxDEV("a", {
                href: hrefFor("analytics/overview"),
                children: "Open analytics overview"
              }, undefined, false, undefined, this),
              /* @__PURE__ */ jsxDEV("a", {
                href: "/dashboard?tab=overview",
                children: "Leave Analytics"
              }, undefined, false, undefined, this)
            ]
          }, undefined, true, undefined, this)
        ]
      }, undefined, true, undefined, this)
    ]
  }, undefined, true, undefined, this);
}
export {
  DashboardAnalyticsRetentionView as default
};
