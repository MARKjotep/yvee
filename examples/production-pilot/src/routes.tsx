import { Page, route } from "yvee/browser";
export const appId = "yvee-tasks-pilot";
declare const __YVEE_BASE__: string;
export const base = __YVEE_BASE__;
export const prefix = base === "/" ? "" : base;
export class Tasks extends Page {
  override body() {
    return <main><h1>Tasks</h1><p>Local staging pilot</p>
      <form id="task-form"><label>Task <input id="title" maxlength={160} required /></label><button type="submit">Add task</button></form>
      <label>Filter <input id="filter" type="search" /></label>
      <p id="notice" role="status">Loading tasks…</p><ul id="task-list"></ul></main>;
  }
}
route("/tasks")(Tasks);
route("/tasks/:id")(Tasks);
