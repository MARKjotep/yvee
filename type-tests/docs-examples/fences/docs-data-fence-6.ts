// @docs-example source=docs/data.md fence=6 part=main
const context = { signal: new AbortController().signal };
// @docs-example-body-start
import { requestJSON } from "yvee";

const total = await requestJSON("/api/total", {
  signal: context.signal,
  validate: (value): value is number =>
    typeof value === "number" && Number.isFinite(value),
  retry: { attempts: 2, delayMs: 100 },
});
// @docs-example-body-end

export {};
