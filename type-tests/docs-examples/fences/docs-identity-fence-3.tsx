// @docs-example source=docs/identity.md fence=3 part=main
// @docs-example-body-start
import { State } from "yvee";

const sharedCount = State(0);
function Counter() {
  return <button on={{ click: () => sharedCount.value++ }}>{sharedCount}</button>;
}

const left = <Counter />;
const right = <Counter />; // both bindings read the same state instance
// @docs-example-body-end

export {};
