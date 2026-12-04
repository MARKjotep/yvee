// @docs-example source=docs/platform-entries.md fence=2 part=main
// @docs-example-body-start
import { BrowserYvee, Page, route } from "yvee/browser";

@route("/")
class HomePage extends Page {
  override body() {
    return <main>Browser app</main>;
  }
}

const app = new BrowserYvee({ base: "/", id: "app-root", history: true });
app.register(HomePage);
const unmount = await app.mount({ hydrate: true });
unmount();
// @docs-example-body-end

export {};
