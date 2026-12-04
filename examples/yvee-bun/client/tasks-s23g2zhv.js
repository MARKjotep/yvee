import {
  State,
  jsxDEV
} from "./index-7hpw8cfd.js";

// examples/yvee-bun/views/tasks.tsx
var tasks = [
  { id: "routes", title: "Review route changes", owner: "Mina", due: "Today" },
  { id: "release", title: "Prepare release notes", owner: "Eli", due: "Tomorrow" },
  { id: "docs", title: "Check browser support guide", owner: "Kai", due: "Friday" }
];
function TasksView() {
  const completed = State(false);
  const completionLabel = State("Mark complete");
  return /* @__PURE__ */ jsxDEV("article", {
    class: "tasks-page",
    children: [
      /* @__PURE__ */ jsxDEV("header", {
        children: [
          /* @__PURE__ */ jsxDEV("p", {
            class: "eyebrow",
            children: "Workspace · Tasks"
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("h1", {
            children: "Task list"
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("p", {
            children: "These rows are rendered on the server and stay available before hydration."
          }, undefined, false, undefined, this)
        ]
      }, undefined, true, undefined, this),
      /* @__PURE__ */ jsxDEV("ul", {
        class: "task-list",
        "aria-label": "Open tasks",
        children: tasks.map((task) => /* @__PURE__ */ jsxDEV("li", {
          class: "task-row",
          children: [
            /* @__PURE__ */ jsxDEV("div", {
              children: [
                /* @__PURE__ */ jsxDEV("strong", {
                  children: task.title
                }, undefined, false, undefined, this),
                /* @__PURE__ */ jsxDEV("span", {
                  children: [
                    task.owner,
                    " · Due ",
                    task.due
                  ]
                }, undefined, true, undefined, this)
              ]
            }, undefined, true, undefined, this),
            task.id === "routes" ? /* @__PURE__ */ jsxDEV("button", {
              type: "button",
              "aria-pressed": completed,
              on: { click: () => {
                completed.value = !completed.value;
                completionLabel.value = completed.value ? "Completed" : "Mark complete";
              } },
              children: completionLabel
            }, undefined, false, undefined, this) : /* @__PURE__ */ jsxDEV("span", {
              class: "task-status",
              children: "Open"
            }, undefined, false, undefined, this)
          ]
        }, task.id, true, undefined, this))
      }, undefined, false, undefined, this)
    ]
  }, undefined, true, undefined, this);
}
export {
  TasksView as default
};
