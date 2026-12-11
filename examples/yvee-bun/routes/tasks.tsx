import { underBase } from "../client-config";
import { Page, route } from "yvee";

export class TasksRoute extends Page {
  override head() {
    return (
      <>
        <title>Tasks · Yvee Bun example</title>
        <meta name="description" content="A server-rendered task list with a small interactive control." />
        <link rel="stylesheet" href={underBase("/styles/tasks.css")} />
      </>
    );
  }

  override body() {
    return import("../views/tasks");
  }
}

route("/tasks")(TasksRoute);
