// @docs-example source=docs/getting-started.md fence=3 part=main
// @docs-example-body-start
import { Page, route } from "yvee";

@route("/users/:id")
class UserPage extends Page<{ name?: string }> {
  override async fetch() {
    return { name: `User ${this.params.id}` };
  }

  override head() {
    return <title>{this.data.name ?? "User"}</title>;
  }

  override body() {
    return (
      <main>
        <h1>{this.data.name ?? "Loading user"}</h1>
      </main>
    );
  }
}
// @docs-example-body-end

export {};
