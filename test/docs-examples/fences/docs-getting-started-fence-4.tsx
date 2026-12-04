// @docs-example source=docs/getting-started.md fence=4 part=main
// @docs-example-body-start
import { State } from "yvee";

const count = State(0);
const view = (
  <button on={{ click: () => count.value++ }}>Clicks: {count}</button>
);
// @docs-example-body-end

export {};
