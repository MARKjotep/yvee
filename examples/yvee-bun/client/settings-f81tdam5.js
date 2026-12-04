import {
  DashboardShell
} from "./index-s91c35j9.js";
import {
  dom
} from "./index-xv9qa2x4.js";

// examples/yvee-bun/views/dashboard/settings.tsx
var preferences = [
  {
    name: "Weekly digest",
    description: "Send a summary every Monday.",
    enabled: true
  },
  {
    name: "Route prefetch",
    description: "Load likely next tabs in the background.",
    enabled: true
  },
  {
    name: "Compact navigation",
    description: "Hide tab hints in the side navigator.",
    enabled: false
  },
  {
    name: "Usage analytics",
    description: "Collect anonymous route timing.",
    enabled: true
  }
];
function DashboardSettingsView({ page }) {
  return /* @__PURE__ */ dom(DashboardShell, {
    page
  }, /* @__PURE__ */ dom("article", {
    class: "dashboard-tab"
  }, /* @__PURE__ */ dom("header", {
    class: "dashboard-tab__intro"
  }, /* @__PURE__ */ dom("p", {
    class: "eyebrow"
  }, "Settings"), /* @__PURE__ */ dom("h1", null, "Make the workspace yours."), /* @__PURE__ */ dom("p", null, "This tab is the ", /* @__PURE__ */ dom("code", null, "/dashboard/settings"), " route. The shell and the tab links stay identical between tabs.")), /* @__PURE__ */ dom("section", {
    class: "dashboard-section"
  }, /* @__PURE__ */ dom("p", {
    class: "eyebrow"
  }, "Workspace preferences"), /* @__PURE__ */ dom("h2", null, "General"), /* @__PURE__ */ dom("ul", {
    class: "dashboard-settings"
  }, preferences.map((setting) => /* @__PURE__ */ dom("li", {
    class: "dashboard-setting",
    key: setting.name
  }, /* @__PURE__ */ dom("span", null, /* @__PURE__ */ dom("strong", null, setting.name), /* @__PURE__ */ dom("small", null, setting.description)), /* @__PURE__ */ dom("input", {
    type: "checkbox",
    checked: setting.enabled,
    "aria-label": setting.name
  })))), /* @__PURE__ */ dom("p", {
    class: "dashboard-note"
  }, "Preferences are placeholders; this demo does not persist changes.")), /* @__PURE__ */ dom("section", {
    class: "dashboard-section"
  }, /* @__PURE__ */ dom("p", {
    class: "eyebrow"
  }, "Next step"), /* @__PURE__ */ dom("h2", null, "Review the tab routes"), /* @__PURE__ */ dom("p", null, "Each tab has its own route class and lazy view chunk. Open another tab to watch the shell persist."), /* @__PURE__ */ dom("div", {
    class: "dashboard-links"
  }, /* @__PURE__ */ dom("a", {
    href: "/dashboard"
  }, "Back to overview"), /* @__PURE__ */ dom("a", {
    href: "/dashboard/analytics"
  }, "See analytics")))));
}
export {
  DashboardSettingsView as default
};
