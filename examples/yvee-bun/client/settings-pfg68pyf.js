import {
  jsxDEV
} from "./index-aemcf862.js";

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
function DashboardSettingsView({ page, cache }) {
  const draft = cache.get()?.draft ?? "";
  return /* @__PURE__ */ jsxDEV("article", {
    class: "dashboard-tab",
    children: [
      /* @__PURE__ */ jsxDEV("header", {
        class: "dashboard-tab__intro",
        children: [
          /* @__PURE__ */ jsxDEV("p", {
            class: "eyebrow",
            children: "Settings"
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("h1", {
            children: "Make the workspace yours."
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("p", {
            children: [
              "This panel is the settings region at",
              " ",
              /* @__PURE__ */ jsxDEV("code", {
                children: "/dashboard?tab=settings"
              }, undefined, false, undefined, this),
              ". The shell and the tab links stay identical between regions."
            ]
          }, undefined, true, undefined, this)
        ]
      }, undefined, true, undefined, this),
      /* @__PURE__ */ jsxDEV("section", {
        class: "dashboard-section",
        children: [
          /* @__PURE__ */ jsxDEV("p", {
            class: "eyebrow",
            children: "Workspace preferences"
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("h2", {
            children: "General"
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("ul", {
            class: "dashboard-settings",
            children: preferences.map((setting) => /* @__PURE__ */ jsxDEV("li", {
              class: "dashboard-setting",
              children: [
                /* @__PURE__ */ jsxDEV("span", {
                  children: [
                    /* @__PURE__ */ jsxDEV("strong", {
                      children: setting.name
                    }, undefined, false, undefined, this),
                    /* @__PURE__ */ jsxDEV("small", {
                      children: setting.description
                    }, undefined, false, undefined, this)
                  ]
                }, undefined, true, undefined, this),
                /* @__PURE__ */ jsxDEV("input", {
                  type: "checkbox",
                  checked: setting.enabled,
                  "aria-label": setting.name
                }, undefined, false, undefined, this)
              ]
            }, setting.name, true, undefined, this))
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("p", {
            class: "dashboard-note",
            children: "Preferences are placeholders; this demo does not persist changes."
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
            children: "Draft notes"
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("p", {
            children: [
              "This draft is kept in the region cache with ",
              /* @__PURE__ */ jsxDEV("code", {
                children: "keepAlive"
              }, undefined, false, undefined, this),
              ", so a re-entered Settings region restores it. While it is unsaved,",
              " ",
              /* @__PURE__ */ jsxDEV("code", {
                children: "regionWillLeave"
              }, undefined, false, undefined, this),
              " blocks tab changes; save or clear it to switch away."
            ]
          }, undefined, true, undefined, this),
          /* @__PURE__ */ jsxDEV("label", {
            children: [
              /* @__PURE__ */ jsxDEV("span", {
                children: "Draft notes"
              }, undefined, false, undefined, this),
              /* @__PURE__ */ jsxDEV("textarea", {
                name: "draft",
                rows: 3,
                placeholder: "Write a note, save it, then try another tab.",
                style: { display: "block", width: "100%", marginTop: ".4rem" },
                on: {
                  input(event) {
                    const value = event.currentTarget.value;
                    cache.set({ draft: value });
                    page.settingsDraft = value;
                  }
                },
                children: draft
              }, undefined, false, undefined, this)
            ]
          }, undefined, true, undefined, this),
          /* @__PURE__ */ jsxDEV("div", {
            class: "dashboard-links",
            children: /* @__PURE__ */ jsxDEV("button", {
              type: "button",
              on: {
                click() {
                  const route = page;
                  route.settingsDraft = "";
                  route.showNotice({
                    tone: "success",
                    message: "Draft saved — you can switch tabs again."
                  });
                }
              },
              children: "Save draft"
            }, undefined, false, undefined, this)
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("p", {
            class: "dashboard-note",
            children: [
              "Saving clears the page's ",
              /* @__PURE__ */ jsxDEV("code", {
                children: "settingsDraft"
              }, undefined, false, undefined, this),
              " copy so the leave hook allows the tab change; the cache keeps the text for the next visit."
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
            children: "Review the tab regions"
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("p", {
            children: "Each tab is a lazily imported region module. Open another tab to watch the shell persist without a page reload."
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("div", {
            class: "dashboard-links",
            children: [
              /* @__PURE__ */ jsxDEV("a", {
                href: "/dashboard",
                children: "Back to overview"
              }, undefined, false, undefined, this),
              /* @__PURE__ */ jsxDEV("a", {
                href: "/dashboard?tab=analytics",
                children: "See analytics"
              }, undefined, false, undefined, this)
            ]
          }, undefined, true, undefined, this)
        ]
      }, undefined, true, undefined, this)
    ]
  }, undefined, true, undefined, this);
}
export {
  DashboardSettingsView as default
};
