// @docs-example source=docs/rendering.md fence=15 part=main
import { Yvee } from "yvee";
const app = new Yvee({ id: "docs-example" });
const renderPage = app.server({ id: "docs-example" });
const request = new Request("https://example.test/");
const data = {};
// @docs-example-body-start
import { renderJSONScript } from "yvee";

const nonce = crypto.randomUUID(); // Generate for each response.
const html = await renderPage({
  url: request.url,
  data,
  nonce,
  signal: request.signal,
});
const responseHTML = html.replace(
  "</head>",
  `${renderJSONScript(data, { id: "payload", nonce })}</head>`,
);
// Set the matching Content-Security-Policy response header in your server.
// @docs-example-body-end

export {};
