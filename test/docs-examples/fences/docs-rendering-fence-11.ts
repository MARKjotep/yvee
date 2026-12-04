// @docs-example source=docs/rendering.md fence=11 part=main
import { Yvee } from "yvee";
const app = new Yvee({ id: "docs-example" });
// @docs-example-body-start
import favicon from "./static/favicon.svg";

app.head({
  link: [{ rel: "icon", type: "image/svg+xml", href: favicon }],
});
// base "/"       -> href="/static/favicon.svg"
// base "/notes/" -> href="/notes/static/favicon.svg"
// @docs-example-body-end

export {};
