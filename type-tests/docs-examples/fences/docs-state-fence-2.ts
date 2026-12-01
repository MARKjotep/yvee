// @docs-example source=docs/state.md fence=2 part=main
// @docs-example-body-start
import { RecState, SetState } from "yvee";

const record = RecState({ name: "Ada", city: "Manila" });
record.set("city", "Cebu");

const selected = SetState<string>([]);
selected.add("featured");
// @docs-example-body-end

export {};
