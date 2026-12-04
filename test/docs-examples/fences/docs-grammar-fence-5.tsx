// @docs-example source=docs/grammar.md fence=5 part=main
// @docs-example-body-start
import { State, StateEffect } from "yvee";

const query = State("earthsea");
const matches = State<string[]>([]);
const stopSearch = await StateEffect<[string]>(
  async (update, term) => {
    const response = await fetch(`/api/books?q=${encodeURIComponent(term)}`, {
      signal: update.signal,
    });
    if (!response.ok) throw new Error(`Search failed: ${response.status}`);
    const titles = (await response.json()) as string[];
    if (update.isCurrent()) matches.value = titles;
  },
  [query],
  { init: true },
);

const searchResults = <ul>{matches}</ul>;
// Call stopSearch when this view's owner is disposed.
// @docs-example-body-end

export {};
