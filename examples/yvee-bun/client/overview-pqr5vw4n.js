import {
  jsxDEV
} from "./index-4kt46jwk.js";

// examples/yvee-bun/views/dashboard/overview.tsx
var stats = [
  { label: "Open tasks", value: "18", note: "4 due this week" },
  { label: "Active members", value: "12", note: "2 invitations pending" },
  { label: "Sync health", value: "99.9%", note: "Last 30 days" }
];
function DashboardOverviewView() {
  return /* @__PURE__ */ jsxDEV("article", {
    class: "dashboard-tab",
    children: [
      /* @__PURE__ */ jsxDEV("header", {
        class: "dashboard-tab__intro",
        children: [
          /* @__PURE__ */ jsxDEV("p", {
            class: "eyebrow",
            children: "Overview"
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("h1", {
            children: "Operations at a glance."
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("p", {
            children: [
              "The dashboard shell stays mounted while each region swaps its own view module in place. This panel is the overview region of",
              " ",
              /* @__PURE__ */ jsxDEV("code", {
                children: "/dashboard"
              }, undefined, false, undefined, this),
              ", and coming back to the dashboard reopens your last tab."
            ]
          }, undefined, true, undefined, this)
        ]
      }, undefined, true, undefined, this),
      /* @__PURE__ */ jsxDEV("div", {
        class: "dashboard-stats",
        children: stats.map((stat) => /* @__PURE__ */ jsxDEV("article", {
          class: "dashboard-stat",
          children: [
            /* @__PURE__ */ jsxDEV("p", {
              class: "dashboard-stat__label",
              children: stat.label
            }, undefined, false, undefined, this),
            /* @__PURE__ */ jsxDEV("strong", {
              children: stat.value
            }, undefined, false, undefined, this),
            /* @__PURE__ */ jsxDEV("small", {
              children: stat.note
            }, undefined, false, undefined, this)
          ]
        }, stat.label, true, undefined, this))
      }, undefined, false, undefined, this),
      /* @__PURE__ */ jsxDEV("section", {
        class: "dashboard-section",
        id: "getting-started",
        children: [
          /* @__PURE__ */ jsxDEV("p", {
            class: "eyebrow",
            children: "First run"
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("h2", {
            children: "Getting started"
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("p", {
            children: "The side navigator swaps regions in place, so switching tabs never reloads the page while every region is still deep-linkable and server-rendered on its own."
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("ol", {
            class: "dashboard-steps",
            children: [
              /* @__PURE__ */ jsxDEV("li", {
                children: "Connect a data source in Settings."
              }, undefined, false, undefined, this),
              /* @__PURE__ */ jsxDEV("li", {
                children: "Invite a teammate and assign a role."
              }, undefined, false, undefined, this),
              /* @__PURE__ */ jsxDEV("li", {
                children: "Open Analytics to review the first sync."
              }, undefined, false, undefined, this)
            ]
          }, undefined, true, undefined, this)
        ]
      }, undefined, true, undefined, this),
      /* @__PURE__ */ jsxDEV("section", {
        class: "dashboard-section",
        id: "quick-links",
        children: [
          /* @__PURE__ */ jsxDEV("p", {
            class: "eyebrow",
            children: "Jump to"
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("h2", {
            children: "Quick links"
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("p", {
            children: [
              "Anchor links such as ",
              /* @__PURE__ */ jsxDEV("code", {
                children: "/dashboard#getting-started"
              }, undefined, false, undefined, this),
              " keep the default region and scroll on the hash fast path."
            ]
          }, undefined, true, undefined, this),
          /* @__PURE__ */ jsxDEV("div", {
            class: "dashboard-links",
            children: [
              /* @__PURE__ */ jsxDEV("a", {
                href: "/dashboard?tab=analytics",
                children: "Open analytics"
              }, undefined, false, undefined, this),
              /* @__PURE__ */ jsxDEV("a", {
                href: "/dashboard?tab=settings",
                children: "Open settings"
              }, undefined, false, undefined, this),
              /* @__PURE__ */ jsxDEV("a", {
                href: "/features",
                children: "See route-specific CSS"
              }, undefined, false, undefined, this)
            ]
          }, undefined, true, undefined, this)
        ]
      }, undefined, true, undefined, this),
      /* @__PURE__ */ jsxDEV("section", {
        class: "dashboard-section",
        id: "notes",
        children: [
          /* @__PURE__ */ jsxDEV("p", {
            class: "eyebrow",
            children: "Notes"
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("h2", {
            children: "Implementation notes"
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("p", {
            children: [
              "The shell is the page body view; it renders the sidebar and the",
              /* @__PURE__ */ jsxDEV("code", {
                children: "regionContent"
              }, undefined, false, undefined, this),
              " outlet, while each tab is its own lazy chunk."
            ]
          }, undefined, true, undefined, this),
          /* @__PURE__ */ jsxDEV("ul", {
            class: "dashboard-steps",
            children: [
              /* @__PURE__ */ jsxDEV("li", {
                children: [
                  /* @__PURE__ */ jsxDEV("code", {
                    children: "rememberRegion"
                  }, undefined, false, undefined, this),
                  " reopens your last tab when you return to the dashboard."
                ]
              }, undefined, true, undefined, this),
              /* @__PURE__ */ jsxDEV("li", {
                children: "Anchor and hash links keep the displayed region and take the hash fast path; a query plus hash is still a full load by design."
              }, undefined, false, undefined, this),
              /* @__PURE__ */ jsxDEV("li", {
                children: [
                  "Analytics restores its region-local scroll offset through",
                  " ",
                  /* @__PURE__ */ jsxDEV("code", {
                    children: "data-scroll-key"
                  }, undefined, false, undefined, this),
                  "."
                ]
              }, undefined, true, undefined, this),
              /* @__PURE__ */ jsxDEV("li", {
                children: [
                  /* @__PURE__ */ jsxDEV("code", {
                    children: "keepAlive"
                  }, undefined, false, undefined, this),
                  " keeps the Settings draft across tab round-trips."
                ]
              }, undefined, true, undefined, this),
              /* @__PURE__ */ jsxDEV("li", {
                children: [
                  /* @__PURE__ */ jsxDEV("code", {
                    children: "regionWillLeave"
                  }, undefined, false, undefined, this),
                  " blocks leaving Settings while its draft is unsaved; save or clear it to navigate on."
                ]
              }, undefined, true, undefined, this),
              /* @__PURE__ */ jsxDEV("li", {
                children: [
                  /* @__PURE__ */ jsxDEV("code", {
                    children: "regionGuards"
                  }, undefined, false, undefined, this),
                  " is supported but unused here, since the demo has no auth."
                ]
              }, undefined, true, undefined, this)
            ]
          }, undefined, true, undefined, this)
        ]
      }, undefined, true, undefined, this)
    ]
  }, undefined, true, undefined, this);
}
export {
  DashboardOverviewView as default
};
