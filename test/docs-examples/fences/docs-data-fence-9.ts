// @docs-example source=docs/data.md fence=9 part=main
const title = "Example";
// @docs-example-body-start
import { requestForm } from "yvee";

const result = await requestForm<{ id: number }>("/api/items", {
  data: { title },
  csrf: true,
  validate: (value): value is { id: number } =>
    typeof value === "object" && value !== null &&
    "id" in value && typeof value.id === "number",
});

if (result.ok) console.log(result.data?.id);
else console.error("Could not save item.");
// @docs-example-body-end

export {};
