// @docs-example source=README.md fence=1 part=main
// @docs-example-body-start
import { Page, Yvee, route } from "yvee";

@route("/")
class HomePage extends Page {
  override head() {
    return { title: "Home" };
  }

  override body() {
    return <main><h1>Hello from Yvee</h1><a href="/about">About</a></main>;
  }
}

@route("/about")
class AboutPage extends Page {
  override body() {
    return <main><h1>About</h1><a href="/">Home</a></main>;
  }
}

const app = new Yvee({ id: "app-root", history: true });
app.register(HomePage, AboutPage);
app.Main((content) => <div class="app-shell">{content}</div>);

// The host HTML must contain this element. Keep the returned cleanup if needed.
const unmount = await app.render({ id: "app-root" });
// @docs-example-body-end

export {};
