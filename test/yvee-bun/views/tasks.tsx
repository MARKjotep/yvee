import { State } from "../../../src/core/core.core";

const tasks = [
  { id: "routes", title: "Review route changes", owner: "Mina", due: "Today" },
  { id: "release", title: "Prepare release notes", owner: "Eli", due: "Tomorrow" },
  { id: "docs", title: "Check browser support guide", owner: "Kai", due: "Friday" },
];

export default function TasksView() {
  const completed = State(false);
  const completionLabel = State("Mark complete");

  return (
    <article class="tasks-page">
      <header>
        <p class="eyebrow">Workspace · Tasks</p>
        <h1>Task list</h1>
        <p>These rows are rendered on the server and stay available before hydration.</p>
      </header>
      <ul class="task-list" aria-label="Open tasks">
        {tasks.map((task) => (
          <li class="task-row" key={task.id}>
            <div>
              <strong>{task.title}</strong>
              <span>{task.owner} · Due {task.due}</span>
            </div>
            {task.id === "routes" ? (
              <button
                type="button"
                aria-pressed={completed}
                on={{ click: () => {
                  completed.value = !completed.value;
                  completionLabel.value = completed.value ? "Completed" : "Mark complete";
                } }}
              >
                {completionLabel}
              </button>
            ) : <span class="task-status">Open</span>}
          </li>
        ))}
      </ul>
    </article>
  );
}
