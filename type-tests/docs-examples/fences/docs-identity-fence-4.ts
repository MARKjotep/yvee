// @docs-example source=docs/identity.md fence=4 part=main
// @docs-example-body-start
import { Derived, State } from "yvee";

const first = State("Ada");
const last = State("Lovelace");
const fullName = await Derived([first, last], (given, family) => `${given} ${family}`);

first.value = "Augusta";
await fullName.flush();
fullName.value; // "Augusta Lovelace"
fullName.dispose();
// @docs-example-body-end

export {};
