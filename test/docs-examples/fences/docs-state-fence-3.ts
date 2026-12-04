// @docs-example source=docs/state.md fence=3 part=main
import { Yvee } from "yvee";
const app = new Yvee({ id: "docs-example" });
// @docs-example-body-start
import { Derived, State, batch } from "yvee";

const price = State(10);
const quantity = State(2);
const total = await Derived(
  [price, quantity],
  (price, quantity) => price * quantity,
  { scope: app.resources },
);

batch(() => {
  price.value = 12;
  quantity.value = 3;
});
await total.flush(); // total.value is 36
// @docs-example-body-end

export {};
