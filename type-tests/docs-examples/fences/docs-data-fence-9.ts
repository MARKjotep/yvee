// @docs-example source=docs/data.md fence=9 part=main
const title = "Example";
// @docs-example-body-start
import { requestForm } from "yvee";

const result = await requestForm<{ id: number }>("/api/items", {
  data: { title },
  csrf: true,
});

if (result.ok) console.log(result.data?.id);
else console.error(result.error);
// @docs-example-body-end

export {};
