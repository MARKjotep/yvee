// @docs-example source=docs/routing.md fence=1 part=main
// @docs-example-body-start
import { Page, Yvee, dom, route } from "yvee";

@route("/users/:id")
class UserPage extends Page<{ name?: string }> {
  override async fetch() {
    return { name: `User ${this.params.id}` };
  }

  override head() {
    return <title>{this.data.name ?? "User"}</title>;
  }

  override body() {
    return <main><h1>{this.data.name ?? "Loading user"}</h1></main>;
  }
}

const app = new Yvee({ id: "app-root" });
app.register(UserPage);
await app.render({ id: "app-root" });
// @docs-example-body-end

export {};
