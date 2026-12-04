// @docs-example source=docs/data.md fence=7 part=main
import { requestJSON } from "yvee";
const title = "Example";
// @docs-example-body-start
requestJSON("/api/items", {
  method: "POST",
  body: JSON.stringify({ title }),
  validate: (value): value is { id: number } =>
    typeof value === "object" && value !== null && "id" in value,
  csrf: true,
});
// @docs-example-body-end

export {};
