// @docs-example source=docs/platform-entries.md fence=3 part=main
// @docs-example-body-start
import { Page, ServerYvee, route } from "yvee/server";

type Session = { user: string };

declare function loadSession(): Promise<{ user: string; close(): void }>;

@route("/")
class HomePage extends Page<Session> {
  override body() {
    return <main>Hello, {this.data.user}</main>;
  }
}

const app = new ServerYvee<Session>({
  base: "/",
  id: "app-root",
  client: "/assets/client.js",
  index: "/assets/app.css",
});
app.register(HomePage);

const render = app.server({
  dataFactory: async ({ onDispose }) => {
    const session = await loadSession();
    onDispose(() => session.close());
    return { user: session.user };
  },
});
const result = await render.withStatus({ url: new URL("https://example.test/") });
void result;
// @docs-example-body-end

export {};
