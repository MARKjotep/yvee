// @docs-example source=docs/grammar.md fence=2 part=main
// @docs-example-body-start
import { State } from "yvee";

const titles = State(["The Left Hand of Darkness", "Kindred"]);
const queue = <ul>{titles}</ul>;
// @docs-example-body-end

export {};
