// @docs-example source=docs/routing.md fence=13 part=main
import { State } from "yvee";
const records = [{ label: "one" }, { label: "two" }];
function List() {
// @docs-example-body-start
const labels = records.map((record) => State(record.label));
return <ul>{labels.map((label) => <li>{label}</li>)}</ul>;
// @docs-example-body-end

}

export {};
