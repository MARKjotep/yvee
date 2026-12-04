// @docs-example source=docs/grammar.md fence=1 part=main
// @docs-example-body-start
import { State } from "yvee";

const finished = State(0);
const counter = (
  <button on={{ click: () => finished.value++ }}>
    Books finished: {finished}
  </button>
);
// @docs-example-body-end

export {};
