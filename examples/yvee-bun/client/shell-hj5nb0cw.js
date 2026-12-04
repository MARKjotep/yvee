import {
  Derived
} from "./index-1d745rcf.js";
import {
  jsxDEV,
  regionLevelIds
} from "./index-jxwb3pf9.js";

// examples/yvee-bun/views/dashboard/shell.tsx
var tabs = [
  { id: "overview", href: "/dashboard?tab=overview", label: "Overview", hint: "Start here" },
  { id: "analytics", href: "/dashboard?tab=analytics", label: "Analytics", hint: "Traffic & usage" },
  { id: "settings", href: "/dashboard?tab=settings", label: "Settings", hint: "Workspace" }
];
var anchors = [
  { href: "/dashboard#getting-started", label: "Getting started" },
  { href: "/dashboard#quick-links", label: "Quick links" },
  { href: "/dashboard#notes", label: "Notes" }
];
function tabAttributes(page, tab) {
  const isLevel = regionLevelIds(page.regions ?? {}).includes(tab.id);
  return Promise.all([
    Derived([page.region], (region) => region === tab.id || region.startsWith(`${tab.id}/`) ? "dashboard-nav__tab dashboard-nav__tab--active" : "dashboard-nav__tab", { scope: page.resources }),
    Derived([page.region], (region) => region === tab.id ? "page" : isLevel && region.startsWith(`${tab.id}/`) ? "true" : "false", { scope: page.resources })
  ]).then(([className, current]) => ({
    class: className,
    "aria-current": current
  }));
}
async function DashboardShell({ page }) {
  const route = page;
  const [
    attributes,
    noticeClass,
    noticeRole,
    noticeLive,
    noticeHidden,
    noticeMessage
  ] = await Promise.all([
    Promise.all(tabs.map((tab) => tabAttributes(page, tab))),
    Derived([route.notice], (notice) => notice ? `dashboard-notice dashboard-notice--${notice.tone}` : "dashboard-notice dashboard-notice--idle", { scope: page.resources }),
    Derived([route.notice], (notice) => notice?.tone === "error" ? "alert" : "status", { scope: page.resources }),
    Derived([route.notice], (notice) => notice?.tone === "error" ? "assertive" : "polite", { scope: page.resources }),
    Derived([route.notice], (notice) => notice === null, { scope: page.resources }),
    Derived([route.notice], (notice) => notice?.message ?? "", { scope: page.resources })
  ]);
  if (typeof window !== "undefined") {
    const onNotice = (event) => {
      route.showNotice(event.detail);
    };
    window.addEventListener("yvee:notice", onNotice);
    page.resources.defer(() => window.removeEventListener("yvee:notice", onNotice));
  }
  return /* @__PURE__ */ jsxDEV("div", {
    class: "dashboard-layout",
    children: [
      /* @__PURE__ */ jsxDEV("aside", {
        class: "dashboard-sidebar",
        children: [
          /* @__PURE__ */ jsxDEV("nav", {
            class: "dashboard-nav",
            "aria-label": "Dashboard",
            children: [
              /* @__PURE__ */ jsxDEV("div", {
                class: "dashboard-brand",
                children: [
                  /* @__PURE__ */ jsxDEV("span", {
                    class: "dashboard-brand__mark",
                    "aria-hidden": "true",
                    children: "Y"
                  }, undefined, false, undefined, this),
                  /* @__PURE__ */ jsxDEV("span", {
                    children: [
                      /* @__PURE__ */ jsxDEV("strong", {
                        children: "Yvee Workspace"
                      }, undefined, false, undefined, this),
                      /* @__PURE__ */ jsxDEV("small", {
                        children: "Operations demo"
                      }, undefined, false, undefined, this)
                    ]
                  }, undefined, true, undefined, this)
                ]
              }, undefined, true, undefined, this),
              /* @__PURE__ */ jsxDEV("p", {
                class: "dashboard-nav__label",
                children: "Tabs"
              }, undefined, false, undefined, this),
              /* @__PURE__ */ jsxDEV("ul", {
                class: "dashboard-nav__tabs",
                children: tabs.map((tab, index) => {
                  const attrs = attributes[index];
                  return /* @__PURE__ */ jsxDEV("li", {
                    children: /* @__PURE__ */ jsxDEV("a", {
                      class: attrs.class,
                      href: tab.href,
                      "aria-current": attrs["aria-current"],
                      children: [
                        /* @__PURE__ */ jsxDEV("span", {
                          children: tab.label
                        }, undefined, false, undefined, this),
                        /* @__PURE__ */ jsxDEV("small", {
                          children: tab.hint
                        }, undefined, false, undefined, this)
                      ]
                    }, undefined, true, undefined, this)
                  }, tab.id, false, undefined, this);
                })
              }, undefined, false, undefined, this),
              /* @__PURE__ */ jsxDEV("p", {
                class: "dashboard-nav__label",
                children: "On this page"
              }, undefined, false, undefined, this),
              /* @__PURE__ */ jsxDEV("div", {
                class: "dashboard-nav__anchors",
                children: anchors.map((anchor) => /* @__PURE__ */ jsxDEV("a", {
                  href: anchor.href,
                  children: anchor.label
                }, anchor.href, false, undefined, this))
              }, undefined, false, undefined, this)
            ]
          }, undefined, true, undefined, this),
          /* @__PURE__ */ jsxDEV("p", {
            class: "dashboard-sidebar__note",
            children: "The sidebar lives in the shared shell. Each tab is a region: only the panel on the right changes, and the page never reloads."
          }, undefined, false, undefined, this)
        ]
      }, undefined, true, undefined, this),
      /* @__PURE__ */ jsxDEV("div", {
        class: "dashboard-panel",
        children: [
          /* @__PURE__ */ jsxDEV("aside", {
            class: noticeClass,
            role: noticeRole,
            "aria-live": noticeLive,
            hidden: noticeHidden,
            children: [
              /* @__PURE__ */ jsxDEV("p", {
                class: "dashboard-notice__message",
                children: noticeMessage
              }, undefined, false, undefined, this),
              /* @__PURE__ */ jsxDEV("button", {
                type: "button",
                class: "dashboard-notice__dismiss",
                on: {
                  click() {
                    route.notice.value = null;
                  }
                },
                children: "Dismiss"
              }, undefined, false, undefined, this)
            ]
          }, undefined, true, undefined, this),
          page.regionContent
        ]
      }, undefined, true, undefined, this)
    ]
  }, undefined, true, undefined, this);
}
export {
  DashboardShell as default
};
