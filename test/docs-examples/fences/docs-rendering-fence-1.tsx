// @docs-example source=docs/rendering.md fence=1 part=main
// @docs-example-body-start
import { State } from "yvee";

const count = State(0);

const view = (
  <>
    <h1>Counter</h1>
    <button on={{ click() { count.value++; } }}>Clicks: {count}</button>
  </>
);
// @docs-example-body-end

export {};
