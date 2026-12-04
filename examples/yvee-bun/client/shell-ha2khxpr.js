import {
  StateHook,
  Stateful,
  dom
} from "./index-b73dg29f.js";

// src/core/state/derived.core.ts
async function Derived(states, compute, options = {}) {
  options.signal?.throwIfAborted();
  options.scope?.signal.throwIfAborted();
  const calculate = () => {
    const value = compute(...states.map((state) => state.value));
    if (value != null && typeof value.then === "function") {
      Promise.resolve(value).catch(() => {});
      throw new TypeError("Derived calculations must be synchronous; use StateEffect for async work.");
    }
    return value;
  };
  const state = new Stateful(calculate(), options);
  const flushOwn = state.flush.bind(state);
  let disposed = false;
  const stop = await StateHook(async () => {
    if (!disposed)
      state.value = calculate();
    await flushOwn();
  }, states, options);
  state.flush = async () => {
    await Promise.all(states.map((source) => source.flush()));
    await flushOwn();
  };
  const dispose = () => {
    disposed = true;
    stop();
  };
  options.scope?.defer(dispose);
  Object.defineProperty(state, "dispose", { value: dispose });
  return state;
}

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
  return Promise.all([
    Derived([page.region], (region) => region === tab.id ? "dashboard-nav__tab dashboard-nav__tab--active" : "dashboard-nav__tab", { scope: page.resources }),
    Derived([page.region], (region) => region === tab.id ? "page" : "false", { scope: page.resources })
  ]).then(([className, current]) => ({
    class: className,
    "aria-current": current
  }));
}
async function DashboardShell({ page }) {
  const attributes = await Promise.all(tabs.map((tab) => tabAttributes(page, tab)));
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
  }, page.regionContent));
}
export {
  DashboardShell as default
};
