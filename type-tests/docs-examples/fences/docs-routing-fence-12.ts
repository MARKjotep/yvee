// @docs-example source=docs/routing.md fence=12 part=main
import { Yvee } from "yvee";
const app = new Yvee({ id: "docs-example" });
// @docs-example-body-start
for (const path of app.listPaths()) {
  console.log(path); // "/", "/about", "/users/id", ...
}
// @docs-example-body-end

export {};
