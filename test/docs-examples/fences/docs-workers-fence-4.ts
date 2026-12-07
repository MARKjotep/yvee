// @docs-example source=docs/workers.md fence=4 part=main
// @docs-example-body-start
import { workerClient } from "yvee/worker";
import type { operations } from "./docs-worker-handler";

const client = workerClient<typeof operations>(
  () => new Worker(new URL("./docs-worker-handler.ts", import.meta.url), { type: "module" }),
);
const count = await client.call("countWords", "one two", { timeoutMs: 5000 });
client.dispose();
// @docs-example-body-end
