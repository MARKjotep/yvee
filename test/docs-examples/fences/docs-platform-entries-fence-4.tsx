// @docs-example source=docs/platform-entries.md fence=4 part=main
// @docs-example-body-start
import { Page, ServerYvee, route } from "yvee/server";

@route("/")
class HomePage extends Page {
  override body() {
    return <main><h1>Home</h1></main>;
  }
}

const app = new ServerYvee({
  id: "app-root",
  client: "/assets/client.js",
  index: "/assets/app.css",
}).register(HomePage);
const render = app.server();

Bun.serve({
  port: 3000,
  routes: { "/assets/*": { dir: "./dist/assets" } },
  async fetch(request) {
    if (request.method !== "GET") {
      return new Response("Method not allowed", { status: 405 });
    }
    const { html, status } = await render.withStatus({
      url: request.url,
      signal: request.signal,
    });
    return new Response(html, {
      status,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  },
});
// @docs-example-body-end

export {};
