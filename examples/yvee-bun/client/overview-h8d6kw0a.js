import {
  dom
} from "./index-ahf9jct8.js";

// examples/yvee-bun/views/dashboard/overview.tsx
var stats = [
  { label: "Open tasks", value: "18", note: "4 due this week" },
  { label: "Active members", value: "12", note: "2 invitations pending" },
  { label: "Sync health", value: "99.9%", note: "Last 30 days" }
];
function DashboardOverviewView() {
  return /* @__PURE__ */ dom("article", {
    class: "dashboard-tab"
  }, /* @__PURE__ */ dom("header", {
    class: "dashboard-tab__intro"
  }, /* @__PURE__ */ dom("p", {
    class: "eyebrow"
  }, "Overview"), /* @__PURE__ */ dom("h1", null, "Operations at a glance."), /* @__PURE__ */ dom("p", null, "The dashboard shell stays mounted while each region swaps its own view module in place. This panel is the overview region of", " ", /* @__PURE__ */ dom("code", null, "/dashboard"), ", and coming back to the dashboard reopens your last tab.")), /* @__PURE__ */ dom("div", {
    class: "dashboard-stats"
  }, stats.map((stat) => /* @__PURE__ */ dom("article", {
    class: "dashboard-stat",
    key: stat.label
  }, /* @__PURE__ */ dom("p", {
    class: "dashboard-stat__label"
  }, stat.label), /* @__PURE__ */ dom("strong", null, stat.value), /* @__PURE__ */ dom("small", null, stat.note)))), /* @__PURE__ */ dom("section", {
    class: "dashboard-section",
    id: "getting-started"
  }, /* @__PURE__ */ dom("p", {
    class: "eyebrow"
  }, "First run"), /* @__PURE__ */ dom("h2", null, "Getting started"), /* @__PURE__ */ dom("p", null, "The side navigator swaps regions in place, so switching tabs never reloads the page while every region is still deep-linkable and server-rendered on its own."), /* @__PURE__ */ dom("ol", {
    class: "dashboard-steps"
  }, /* @__PURE__ */ dom("li", null, "Connect a data source in Settings."), /* @__PURE__ */ dom("li", null, "Invite a teammate and assign a role."), /* @__PURE__ */ dom("li", null, "Open Analytics to review the first sync."))), /* @__PURE__ */ dom("section", {
    class: "dashboard-section",
    id: "quick-links"
  }, /* @__PURE__ */ dom("p", {
    class: "eyebrow"
  }, "Jump to"), /* @__PURE__ */ dom("h2", null, "Quick links"), /* @__PURE__ */ dom("p", null, "Anchor links such as ", /* @__PURE__ */ dom("code", null, "/dashboard#getting-started"), " keep the default region and scroll on the hash fast path."), /* @__PURE__ */ dom("div", {
    class: "dashboard-links"
  }, /* @__PURE__ */ dom("a", {
    href: "/dashboard?tab=analytics"
  }, "Open analytics"), /* @__PURE__ */ dom("a", {
    href: "/dashboard?tab=settings"
  }, "Open settings"), /* @__PURE__ */ dom("a", {
    href: "/features"
  }, "See route-specific CSS"))), /* @__PURE__ */ dom("section", {
    class: "dashboard-section",
    id: "notes"
  }, /* @__PURE__ */ dom("p", {
    class: "eyebrow"
  }, "Notes"), /* @__PURE__ */ dom("h2", null, "Implementation notes"), /* @__PURE__ */ dom("p", null, "The shell is the page body view; it renders the sidebar and the", /* @__PURE__ */ dom("code", null, "regionContent"), " outlet, while each tab is its own lazy chunk."), /* @__PURE__ */ dom("ul", {
    class: "dashboard-steps"
  }, /* @__PURE__ */ dom("li", null, /* @__PURE__ */ dom("code", null, "rememberRegion"), " reopens your last tab when you return to the dashboard."), /* @__PURE__ */ dom("li", null, "Anchor and hash links keep the displayed region and take the hash fast path; a query plus hash is still a full load by design."), /* @__PURE__ */ dom("li", null, "Analytics restores its region-local scroll offset through", " ", /* @__PURE__ */ dom("code", null, "data-scroll-key"), "."), /* @__PURE__ */ dom("li", null, /* @__PURE__ */ dom("code", null, "keepAlive"), " keeps the Settings draft across tab round-trips."), /* @__PURE__ */ dom("li", null, /* @__PURE__ */ dom("code", null, "regionWillLeave"), " blocks leaving Settings while its draft is unsaved; save or clear it to navigate on."), /* @__PURE__ */ dom("li", null, /* @__PURE__ */ dom("code", null, "regionGuards"), " is supported but unused here, since the demo has no auth."))));
}
export {
  DashboardOverviewView as default
};
