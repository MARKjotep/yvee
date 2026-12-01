// @docs-example source=docs/routing.md fence=11 part=main
import { Yvee } from "yvee";
const app = new Yvee({ id: "docs-example" });
// @docs-example-body-start
import { Page, dom, error, route } from "yvee";

@error(404)
class NotFoundPage extends Page {
  override body() {
    return <main role="status">Nothing here.</main>;
  }
}

app.register(NotFoundPage);
// @docs-example-body-end

export {};
