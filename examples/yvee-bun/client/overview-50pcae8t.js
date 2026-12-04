import {
  DashboardShell
} from "./index-s91c35j9.js";
import {
  dom
} from "./index-xv9qa2x4.js";

// examples/yvee-bun/views/dashboard/overview.tsx
var stats = [
  { label: "Open tasks", value: "18", note: "4 due this week" },
  { label: "Active members", value: "12", note: "2 invitations pending" },
  { label: "Sync health", value: "99.9%", note: "Last 30 days" }
];
function DashboardOverviewView({ page }) {
  return /* @__PURE__ */ dom(DashboardShell, {
    page
  }, /* @__PURE__ */ dom("article", {
    class: "dashboard-tab"
  }, /* @__PURE__ */ dom("header", {
    class: "dashboard-tab__intro"
  }, /* @__PURE__ */ dom("p", {
    class: "eyebrow"
  }, "Overview"), /* @__PURE__ */ dom("h1", null, "Operations at a glance."), /* @__PURE__ */ dom("p", null, "The dashboard shell stays put while each tab loads its own view module. This panel is the ", /* @__PURE__ */ dom("code", null, "/dashboard"), " route.")), /* @__PURE__ */ dom("div", {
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
  }, "First run"), /* @__PURE__ */ dom("h2", null, "Getting started"), /* @__PURE__ */ dom("p", null, "The side navigator links to real routes, so every tab is bookmarked and server-rendered independently."), /* @__PURE__ */ dom("ol", {
    class: "dashboard-steps"
  }, /* @__PURE__ */ dom("li", null, "Connect a data source in Settings."), /* @__PURE__ */ dom("li", null, "Invite a teammate and assign a role."), /* @__PURE__ */ dom("li", null, "Open Analytics to review the first sync."))), /* @__PURE__ */ dom("section", {
    class: "dashboard-section",
    id: "quick-links"
  }, /* @__PURE__ */ dom("p", {
    class: "eyebrow"
  }, "Jump to"), /* @__PURE__ */ dom("h2", null, "Quick links"), /* @__PURE__ */ dom("p", null, "Anchor links such as ", /* @__PURE__ */ dom("code", null, "/dashboard#getting-started"), " keep the same route and scroll to a section."), /* @__PURE__ */ dom("div", {
    class: "dashboard-links"
  }, /* @__PURE__ */ dom("a", {
    href: "/dashboard/analytics"
  }, "Open analytics"), /* @__PURE__ */ dom("a", {
    href: "/dashboard/settings"
  }, "Open settings"), /* @__PURE__ */ dom("a", {
    href: "/features"
  }, "See route-specific CSS"))), /* @__PURE__ */ dom("section", {
    class: "dashboard-section",
    id: "notes"
  }, /* @__PURE__ */ dom("p", {
    class: "eyebrow"
  }, "Notes"), /* @__PURE__ */ dom("h2", null, "Implementation notes"), /* @__PURE__ */ dom("p", null, "The shell is a shared view module. It renders the sidebar and the content slot; the three route classes only choose which tab view to import."), /* @__PURE__ */ dom("blockquote", {
    class: "dashboard-note"
  }, "Each tab is a distinct URL with its own lazy chunk, so direct loads work without client-side state."))));
}
export {
  DashboardOverviewView as default
};
