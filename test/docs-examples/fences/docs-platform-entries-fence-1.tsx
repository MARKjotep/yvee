// @docs-example source=docs/platform-entries.md fence=1 part=main
// @docs-example-body-start
import { Page, Yvee, route } from "yvee";

@route("/")
class HomePage extends Page {
  override body() {
    return <main>Still using the compatible root app</main>;
  }
}

const app = new Yvee({ id: "app-root", history: true });
app.register(HomePage);
const render = app.render(); // Existing callable and promise-compatible API.
void render;
// @docs-example-body-end

export {};
