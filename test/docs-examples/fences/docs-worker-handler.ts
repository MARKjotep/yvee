// @docs-example source=docs/workers.md fence=3 part=main
// @docs-example-body-start
import { serveWorker } from "yvee/worker";

export const operations = {
  countWords(text: string) {
    return text.trim() ? text.trim().split(/\s+/).length : 0;
  },
};

serveWorker(operations);
// @docs-example-body-end
