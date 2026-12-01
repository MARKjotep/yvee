// @docs-example source=docs/state.md fence=5 part=main
import { State, Yvee } from "yvee";
const query = State("");
const results = State<unknown>(undefined);
const page = { resources: new Yvee({ id: "docs-example" }).resources };
// @docs-example-body-start
import { StateEffect } from "yvee";

await StateEffect<[string]>(
  async (update, query) => {
    const response = await fetch(`/search?q=${encodeURIComponent(query)}`, {
      signal: update.signal,
    });
    const result = await response.json();
    if (update.isCurrent()) results.value = result;
  },
  [query],
  { scope: page.resources },
);
// @docs-example-body-end

export {};
