// @docs-example source=docs/assets.md fence=3 part=main
// @docs-example-body-start
import { copyFile } from "node:fs/promises";
import { join } from "node:path";

await copyFile(
  join(process.cwd(), "src/greenhouse.svg"),
  join(process.cwd(), "dist/client/greenhouse.svg"),
);
// @docs-example-body-end
