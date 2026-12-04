import {
  jsxDEV,
  Fragment
} from "./index-sgfh84mc.js";

// examples/yvee-bun/views/studio.tsx
var head = () => /* @__PURE__ */ jsxDEV(Fragment, {
  children: [
    /* @__PURE__ */ jsxDEV("meta", {
      property: "og:title",
      content: "Field Studio — grow ideas in the open"
    }, undefined, false, undefined, this),
    /* @__PURE__ */ jsxDEV("meta", {
      property: "og:image",
      content: "/assets/greenhouse-hero.png"
    }, undefined, false, undefined, this)
  ]
}, undefined, true, undefined, this);
var projects = [
  { number: "01", title: "A slower kind of technology", type: "Field note · 8 min" },
  { number: "02", title: "Designing with the seasons", type: "Research · 12 min" },
  { number: "03", title: "A greenhouse for new ideas", type: "Studio visit · 5 min" }
];
function StudioView() {
  return /* @__PURE__ */ jsxDEV("article", {
    class: "route-card studio-card",
    children: [
      /* @__PURE__ */ jsxDEV("header", {
        class: "studio-intro",
        children: [
          /* @__PURE__ */ jsxDEV("p", {
            class: "eyebrow",
            children: "Field studio · Issue 04"
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("h1", {
            children: "Make room for better ideas."
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("p", {
            class: "studio-lede",
            children: "A small collection of field notes about patient technology, living systems, and the places where the two can meet."
          }, undefined, false, undefined, this)
        ]
      }, undefined, true, undefined, this),
      /* @__PURE__ */ jsxDEV("div", {
        class: "studio-hero",
        role: "img",
        "aria-label": "A glass greenhouse glowing among coastal plants at golden hour",
        children: /* @__PURE__ */ jsxDEV("div", {
          class: "studio-hero__caption",
          children: [
            /* @__PURE__ */ jsxDEV("span", {
              children: "North coast research house"
            }, undefined, false, undefined, this),
            /* @__PURE__ */ jsxDEV("span", {
              children: "51° 30′ N · 00° 07′ W"
            }, undefined, false, undefined, this)
          ]
        }, undefined, true, undefined, this)
      }, undefined, false, undefined, this),
      /* @__PURE__ */ jsxDEV("section", {
        class: "studio-story",
        "aria-labelledby": "studio-story-title",
        children: [
          /* @__PURE__ */ jsxDEV("div", {
            children: [
              /* @__PURE__ */ jsxDEV("p", {
                class: "eyebrow",
                children: "The practice"
              }, undefined, false, undefined, this),
              /* @__PURE__ */ jsxDEV("h2", {
                id: "studio-story-title",
                children: "Built to notice the small things."
              }, undefined, false, undefined, this)
            ]
          }, undefined, true, undefined, this),
          /* @__PURE__ */ jsxDEV("p", {
            children: "The studio is a working space for experiments that need time: a prototype on one table, seedlings on another, and a long list of questions still worth asking. The best work often starts with observation instead of a roadmap."
          }, undefined, false, undefined, this)
        ]
      }, undefined, true, undefined, this),
      /* @__PURE__ */ jsxDEV("section", {
        class: "field-notes",
        "aria-labelledby": "field-notes-title",
        children: [
          /* @__PURE__ */ jsxDEV("div", {
            class: "section-heading",
            children: [
              /* @__PURE__ */ jsxDEV("div", {
                children: [
                  /* @__PURE__ */ jsxDEV("p", {
                    class: "eyebrow",
                    children: "From the notebook"
                  }, undefined, false, undefined, this),
                  /* @__PURE__ */ jsxDEV("h2", {
                    id: "field-notes-title",
                    children: "Recent field notes"
                  }, undefined, false, undefined, this)
                ]
              }, undefined, true, undefined, this),
              /* @__PURE__ */ jsxDEV("span", {
                class: "section-count",
                children: "03 stories"
              }, undefined, false, undefined, this)
            ]
          }, undefined, true, undefined, this),
          /* @__PURE__ */ jsxDEV("div", {
            class: "field-note-list",
            children: projects.map((project) => /* @__PURE__ */ jsxDEV("article", {
              class: "field-note",
              children: [
                /* @__PURE__ */ jsxDEV("span", {
                  class: "field-note__number",
                  children: project.number
                }, undefined, false, undefined, this),
                /* @__PURE__ */ jsxDEV("h3", {
                  children: project.title
                }, undefined, false, undefined, this),
                /* @__PURE__ */ jsxDEV("span", {
                  class: "field-note__type",
                  children: project.type
                }, undefined, false, undefined, this)
              ]
            }, project.number, true, undefined, this))
          }, undefined, false, undefined, this)
        ]
      }, undefined, true, undefined, this),
      /* @__PURE__ */ jsxDEV("footer", {
        class: "studio-footer",
        children: [
          /* @__PURE__ */ jsxDEV("span", {
            children: "Good work takes root."
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("a", {
            href: "/metadata",
            children: [
              "Inspect the SSR data route ",
              /* @__PURE__ */ jsxDEV("span", {
                "aria-hidden": "true",
                children: "↗"
              }, undefined, false, undefined, this)
            ]
          }, undefined, true, undefined, this)
        ]
      }, undefined, true, undefined, this)
    ]
  }, undefined, true, undefined, this);
}
export {
  StudioView as default,
  head
};
