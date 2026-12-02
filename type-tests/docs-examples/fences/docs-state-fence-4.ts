// @docs-example source=docs/state.md fence=4 part=main
// @docs-example-body-start
import { State, batch } from "yvee";

const count = State(0, {
  onError: (_error) => console.error("State subscriber failed."),
});

batch(() => {
  count.value = 1;
  count.value = 2;
});

await count.flush();
// @docs-example-body-end

export {};
