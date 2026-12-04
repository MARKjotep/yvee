import {
  Derived
} from "./index-5z8kfhyt.js";
import {
  dom,
  regionLevelIds
} from "./index-ahf9jct8.js";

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
  return /* @__PURE__ */ dom("div", {
    class: "dashboard-layout"
  }, /* @__PURE__ */ dom("aside", {
    class: "dashboard-sidebar"
  }, /* @__PURE__ */ dom("nav", {
    class: "dashboard-nav",
    "aria-label": "Dashboard"
  }, /* @__PURE__ */ dom("div", {
    class: "dashboard-brand"
  }, /* @__PURE__ */ dom("span", {
    class: "dashboard-brand__mark",
    "aria-hidden": "true"
  }, "Y"), /* @__PURE__ */ dom("span", null, /* @__PURE__ */ dom("strong", null, "Yvee Workspace"), /* @__PURE__ */ dom("small", null, "Operations demo"))), /* @__PURE__ */ dom("p", {
    class: "dashboard-nav__label"
  }, "Tabs"), /* @__PURE__ */ dom("ul", {
    class: "dashboard-nav__tabs"
  }, tabs.map((tab, index) => {
    const attrs = attributes[index];
    return /* @__PURE__ */ dom("li", {
      key: tab.id
    }, /* @__PURE__ */ dom("a", {
      class: attrs.class,
      href: tab.href,
      "aria-current": attrs["aria-current"]
    }, /* @__PURE__ */ dom("span", null, tab.label), /* @__PURE__ */ dom("small", null, tab.hint)));
  })), /* @__PURE__ */ dom("p", {
    class: "dashboard-nav__label"
  }, "On this page"), /* @__PURE__ */ dom("div", {
    class: "dashboard-nav__anchors"
  }, anchors.map((anchor) => /* @__PURE__ */ dom("a", {
    href: anchor.href,
    key: anchor.href
  }, anchor.label)))), /* @__PURE__ */ dom("p", {
    class: "dashboard-sidebar__note"
  }, "The sidebar lives in the shared shell. Each tab is a region: only the panel on the right changes, and the page never reloads.")), /* @__PURE__ */ dom("div", {
    class: "dashboard-panel"
  }, /* @__PURE__ */ dom("aside", {
    class: noticeClass,
    role: noticeRole,
    "aria-live": noticeLive,
    hidden: noticeHidden
  }, /* @__PURE__ */ dom("p", {
    class: "dashboard-notice__message"
  }, noticeMessage), /* @__PURE__ */ dom("button", {
    type: "button",
    class: "dashboard-notice__dismiss",
    on: {
      click() {
        route.notice.value = null;
      }
    }
  }, "Dismiss")), page.regionContent));
}
export {
  DashboardShell as default
};
