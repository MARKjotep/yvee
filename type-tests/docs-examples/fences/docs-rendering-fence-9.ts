// @docs-example source=docs/rendering.md fence=9 part=main
import { Yvee } from "yvee";
const app = new Yvee({ id: "docs-example" });
// @docs-example-body-start
for (const path of app.listPaths()) {
  const html = await app.renderHTML(path, { data: {} });
  const filename = `./output${path === "/" ? "" : path}/index.html`;
  await Bun.write(filename, html);
}

// Supply a real ID for a specific page:
const html = await app.renderHTML("/users/42");
await Bun.write("./output/users/42/index.html", html);
// @docs-example-body-end

export {};
