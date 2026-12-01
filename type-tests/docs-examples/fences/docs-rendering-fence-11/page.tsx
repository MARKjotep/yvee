// @docs-example source=docs/rendering.md fence=11 part=page.tsx
// @docs-example-body-start
import { Page, State, route } from "yvee";

@route("/status")
export class StatusPage extends Page {
  title = State("Initial title");
  override body() {
    return import("./status-view");
  }
}
// @docs-example-body-end
