import {
  dom
} from "./index-b73dg29f.js";

// examples/yvee-bun/views/dashboard/settings.tsx
var preferences = [
  {
    name: "Weekly digest",
    description: "Send a summary every Monday.",
    enabled: true
  },
  {
    name: "Route prefetch",
    description: "Load likely next regions in the background.",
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
function DashboardSettingsView() {
  return /* @__PURE__ */ dom("article", {
    class: "dashboard-tab"
  }, /* @__PURE__ */ dom("header", {
    class: "dashboard-tab__intro"
  }, /* @__PURE__ */ dom("p", {
    class: "eyebrow"
  }, "Settings"), /* @__PURE__ */ dom("h1", null, "Make the workspace yours."), /* @__PURE__ */ dom("p", null, "This panel is the settings region at", " ", /* @__PURE__ */ dom("code", null, "/dashboard?tab=settings"), ". The shell and the tab links stay identical between regions.")), /* @__PURE__ */ dom("section", {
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
  }, "Next step"), /* @__PURE__ */ dom("h2", null, "Review the tab regions"), /* @__PURE__ */ dom("p", null, "Each tab is a lazily imported region module. Open another tab to watch the shell persist without a page reload."), /* @__PURE__ */ dom("div", {
    class: "dashboard-links"
  }, /* @__PURE__ */ dom("a", {
    href: "/dashboard"
  }, "Back to overview"), /* @__PURE__ */ dom("a", {
    href: "/dashboard?tab=analytics"
  }, "See analytics"))));
}
export {
  DashboardSettingsView as default
};
