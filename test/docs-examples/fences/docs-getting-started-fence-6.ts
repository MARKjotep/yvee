// @docs-example source=docs/getting-started.md fence=6 part=main
import { Yvee } from "yvee";
// @docs-example-body-start
new Yvee({ client: "/client" });          // resolves to /client/index.js
new Yvee({ client: "/client/custom.js" }); // explicit file
// @docs-example-body-end

export {};
