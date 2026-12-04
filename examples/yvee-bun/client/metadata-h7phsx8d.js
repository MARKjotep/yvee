import {
  jsxDEV
} from "./index-sgfh84mc.js";

// examples/yvee-bun/views/metadata.tsx
function MetadataView({ page }) {
  const ssr = page.data.ssr;
  const clientPost = page.data.clientPost;
  return /* @__PURE__ */ jsxDEV("article", {
    class: "route-card metadata-card",
    children: [
      /* @__PURE__ */ jsxDEV("header", {
        class: "metadata-intro",
        children: [
          /* @__PURE__ */ jsxDEV("p", {
            class: "eyebrow",
            children: "SSR → browser POST → route data"
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("h1", {
            children: "One request, two runtimes."
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("p", {
            children: "This document was rendered with request data on Bun. During client route loading, the page sends that same payload back to Bun with POST and displays the response below."
          }, undefined, false, undefined, this)
        ]
      }, undefined, true, undefined, this),
      /* @__PURE__ */ jsxDEV("section", {
        class: "payload-panel",
        "aria-labelledby": "ssr-payload-title",
        children: [
          /* @__PURE__ */ jsxDEV("div", {
            class: "panel-heading",
            children: [
              /* @__PURE__ */ jsxDEV("div", {
                children: [
                  /* @__PURE__ */ jsxDEV("p", {
                    class: "eyebrow",
                    children: "Server snapshot"
                  }, undefined, false, undefined, this),
                  /* @__PURE__ */ jsxDEV("h2", {
                    id: "ssr-payload-title",
                    children: "Data passed into SSR"
                  }, undefined, false, undefined, this)
                ]
              }, undefined, true, undefined, this),
              /* @__PURE__ */ jsxDEV("span", {
                class: "status-pill status-pill--server",
                children: "Rendered on Bun"
              }, undefined, false, undefined, this)
            ]
          }, undefined, true, undefined, this),
          /* @__PURE__ */ jsxDEV("dl", {
            class: "payload-grid",
            children: [
              /* @__PURE__ */ jsxDEV("div", {
                children: [
                  /* @__PURE__ */ jsxDEV("dt", {
                    children: "Request id"
                  }, undefined, false, undefined, this),
                  /* @__PURE__ */ jsxDEV("dd", {
                    children: ssr?.requestId ?? "No SSR payload"
                  }, undefined, false, undefined, this)
                ]
              }, undefined, true, undefined, this),
              /* @__PURE__ */ jsxDEV("div", {
                children: [
                  /* @__PURE__ */ jsxDEV("dt", {
                    children: "Requested path"
                  }, undefined, false, undefined, this),
                  /* @__PURE__ */ jsxDEV("dd", {
                    children: ssr?.path ?? page.path
                  }, undefined, false, undefined, this)
                ]
              }, undefined, true, undefined, this),
              /* @__PURE__ */ jsxDEV("div", {
                children: [
                  /* @__PURE__ */ jsxDEV("dt", {
                    children: "Visitor"
                  }, undefined, false, undefined, this),
                  /* @__PURE__ */ jsxDEV("dd", {
                    children: ssr?.visitor?.name ?? "Unknown"
                  }, undefined, false, undefined, this)
                ]
              }, undefined, true, undefined, this),
              /* @__PURE__ */ jsxDEV("div", {
                children: [
                  /* @__PURE__ */ jsxDEV("dt", {
                    children: "Plan"
                  }, undefined, false, undefined, this),
                  /* @__PURE__ */ jsxDEV("dd", {
                    children: ssr?.visitor?.plan ?? "—"
                  }, undefined, false, undefined, this)
                ]
              }, undefined, true, undefined, this),
              /* @__PURE__ */ jsxDEV("div", {
                children: [
                  /* @__PURE__ */ jsxDEV("dt", {
                    children: "Rendered at"
                  }, undefined, false, undefined, this),
                  /* @__PURE__ */ jsxDEV("dd", {
                    children: ssr?.renderedAt ?? "—"
                  }, undefined, false, undefined, this)
                ]
              }, undefined, true, undefined, this),
              /* @__PURE__ */ jsxDEV("div", {
                children: [
                  /* @__PURE__ */ jsxDEV("dt", {
                    children: "Feature flags"
                  }, undefined, false, undefined, this),
                  /* @__PURE__ */ jsxDEV("dd", {
                    children: ssr?.featureFlags?.join(", ") ?? "—"
                  }, undefined, false, undefined, this)
                ]
              }, undefined, true, undefined, this)
            ]
          }, undefined, true, undefined, this)
        ]
      }, undefined, true, undefined, this),
      /* @__PURE__ */ jsxDEV("section", {
        class: "payload-panel payload-panel--client",
        "aria-labelledby": "post-response-title",
        children: [
          /* @__PURE__ */ jsxDEV("div", {
            class: "panel-heading",
            children: [
              /* @__PURE__ */ jsxDEV("div", {
                children: [
                  /* @__PURE__ */ jsxDEV("p", {
                    class: "eyebrow",
                    children: "Browser request"
                  }, undefined, false, undefined, this),
                  /* @__PURE__ */ jsxDEV("h2", {
                    id: "post-response-title",
                    children: "POST response"
                  }, undefined, false, undefined, this)
                ]
              }, undefined, true, undefined, this),
              /* @__PURE__ */ jsxDEV("span", {
                class: `status-pill ${clientPost ? "status-pill--ok" : "status-pill--waiting"}`,
                children: clientPost ? "POST received" : "Waiting for client"
              }, undefined, false, undefined, this)
            ]
          }, undefined, true, undefined, this),
          clientPost ? /* @__PURE__ */ jsxDEV("dl", {
            class: "payload-grid",
            children: [
              /* @__PURE__ */ jsxDEV("div", {
                children: [
                  /* @__PURE__ */ jsxDEV("dt", {
                    children: "HTTP method"
                  }, undefined, false, undefined, this),
                  /* @__PURE__ */ jsxDEV("dd", {
                    children: clientPost.method
                  }, undefined, false, undefined, this)
                ]
              }, undefined, true, undefined, this),
              /* @__PURE__ */ jsxDEV("div", {
                children: [
                  /* @__PURE__ */ jsxDEV("dt", {
                    children: "Accepted"
                  }, undefined, false, undefined, this),
                  /* @__PURE__ */ jsxDEV("dd", {
                    children: clientPost.accepted ? "Yes" : "No"
                  }, undefined, false, undefined, this)
                ]
              }, undefined, true, undefined, this),
              /* @__PURE__ */ jsxDEV("div", {
                children: [
                  /* @__PURE__ */ jsxDEV("dt", {
                    children: "Echoed request id"
                  }, undefined, false, undefined, this),
                  /* @__PURE__ */ jsxDEV("dd", {
                    children: clientPost.receivedRequestId
                  }, undefined, false, undefined, this)
                ]
              }, undefined, true, undefined, this),
              /* @__PURE__ */ jsxDEV("div", {
                children: [
                  /* @__PURE__ */ jsxDEV("dt", {
                    children: "Visitor received"
                  }, undefined, false, undefined, this),
                  /* @__PURE__ */ jsxDEV("dd", {
                    children: clientPost.receivedVisitor
                  }, undefined, false, undefined, this)
                ]
              }, undefined, true, undefined, this),
              /* @__PURE__ */ jsxDEV("div", {
                children: [
                  /* @__PURE__ */ jsxDEV("dt", {
                    children: "Processed at"
                  }, undefined, false, undefined, this),
                  /* @__PURE__ */ jsxDEV("dd", {
                    children: clientPost.serverProcessedAt
                  }, undefined, false, undefined, this)
                ]
              }, undefined, true, undefined, this)
            ]
          }, undefined, true, undefined, this) : /* @__PURE__ */ jsxDEV("p", {
            class: "waiting-copy",
            children: [
              "The server-rendered snapshot is already visible. Hydration starts the browser fetch, which POSTs that snapshot to ",
              /* @__PURE__ */ jsxDEV("code", {
                children: "/api/ssr-payload"
              }, undefined, false, undefined, this),
              "."
            ]
          }, undefined, true, undefined, this)
        ]
      }, undefined, true, undefined, this),
      /* @__PURE__ */ jsxDEV("section", {
        class: "metadata-checklist",
        "aria-labelledby": "metadata-list-title",
        children: [
          /* @__PURE__ */ jsxDEV("p", {
            class: "eyebrow",
            children: "Head inspection"
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("h2", {
            id: "metadata-list-title",
            children: "Metadata on this route"
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("p", {
            children: "Open DevTools and inspect the document head: description, author, keywords, robots, theme color, Open Graph, Twitter card, canonical link, image preload, and JSON-LD all come from this route."
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("a", {
            class: "route-link",
            href: "/studio",
            children: "See the generated studio hero"
          }, undefined, false, undefined, this)
        ]
      }, undefined, true, undefined, this)
    ]
  }, undefined, true, undefined, this);
}
export {
  MetadataView as default
};
