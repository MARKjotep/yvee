// @docs-example source=README.md fence=2 part=main
// @docs-example-body-start
import { State } from "yvee";

const count = State(0);
const button = (
  <button on={{ click: () => count.value++ }}>Clicks: {count}</button>
);
// @docs-example-body-end

export {};
