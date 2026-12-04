import {
  dom
} from "./index-ahf9jct8.js";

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
  return /* @__PURE__ */ dom("article", {
    class: "dashboard-tab"
  }, /* @__PURE__ */ dom("header", {
    class: "dashboard-tab__intro"
  }, /* @__PURE__ */ dom("p", {
    class: "eyebrow"
  }, "Analytics · Retention"), /* @__PURE__ */ dom("h1", null, "Cohorts that stick around."), /* @__PURE__ */ dom("p", null, "This panel is the retention view at", " ", /* @__PURE__ */ dom("code", null, "/dashboard?tab=analytics%2Fretention"), ". It shares the Analytics chrome and swaps only the leaf below the sub-nav.")), /* @__PURE__ */ dom("div", {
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
  }, "Recent cohorts"), /* @__PURE__ */ dom("h2", null, "Returning teams"), /* @__PURE__ */ dom("p", null, "Each cohort keeps its own return window, so a single drop-off does not hide the teams that come back."), /* @__PURE__ */ dom("ul", {
    class: "dashboard-list"
  }, cohorts.map((cohort) => /* @__PURE__ */ dom("li", {
    key: cohort.name
  }, /* @__PURE__ */ dom("code", null, cohort.name), /* @__PURE__ */ dom("span", null, cohort.detail))))), /* @__PURE__ */ dom("section", {
    class: "dashboard-section"
  }, /* @__PURE__ */ dom("p", {
    class: "eyebrow"
  }, "Keep-state"), /* @__PURE__ */ dom("h2", null, "Draft cohort note"), /* @__PURE__ */ dom("p", null, "This draft is kept in the region cache with ", /* @__PURE__ */ dom("code", null, "keepAlive"), ". Switch to Overview and back, or leave Analytics and return: the draft is still here because state is cached per composite region id."), /* @__PURE__ */ dom("label", null, /* @__PURE__ */ dom("span", null, "Draft cohort note"), /* @__PURE__ */ dom("textarea", {
    name: "draft",
    rows: 3,
    placeholder: "Write a note, switch views, then come back.",
    style: { display: "block", width: "100%", marginTop: ".4rem" },
    on: {
      input(event) {
        const value = event.currentTarget.value;
        cache.set({ draft: value });
      }
    }
  }, draft)), /* @__PURE__ */ dom("p", {
    class: "dashboard-note"
  }, "The draft survives Analytics → Overview → Analytics because", /* @__PURE__ */ dom("code", null, "keepAlive"), " retains it under", " ", /* @__PURE__ */ dom("code", null, "analytics/retention"), ", not under the outer Analytics id.")), /* @__PURE__ */ dom("section", {
    class: "dashboard-section"
  }, /* @__PURE__ */ dom("p", {
    class: "eyebrow"
  }, "Next step"), /* @__PURE__ */ dom("h2", null, "Compare the inner views"), /* @__PURE__ */ dom("p", null, "The Analytics sub-nav swaps leaves in place; the outer sidebar still treats the whole Analytics subtree as one active tab."), /* @__PURE__ */ dom("div", {
    class: "dashboard-links"
  }, /* @__PURE__ */ dom("a", {
    href: hrefFor("analytics/overview")
  }, "Open analytics overview"), /* @__PURE__ */ dom("a", {
    href: "/dashboard?tab=overview"
  }, "Leave Analytics"))));
}
export {
  DashboardAnalyticsRetentionView as default
};
