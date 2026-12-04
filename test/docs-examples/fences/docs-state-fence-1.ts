// @docs-example source=docs/state.md fence=1 part=main
// @docs-example-body-start
import { State, RecState, SetState, shallowEqual } from "yvee";

const profile = State({ name: "Ada", city: "Manila" });
profile.value = { ...profile.value, city: "Cebu" };

// Skip new flat records whose own enumerable keys/values are unchanged.
const filters = State({ query: "", page: 1 }, { equals: shallowEqual });

// A custom comparator returns true to keep the previous value and skip work.
const item = State(
  { id: 1, label: "Ada" },
  {
    equals: (previous, next) =>
      previous.id === next.id && previous.label === next.label,
  },
);

const pulse = State(0, { equals: false }); // notify on every assignment
// @docs-example-body-end

export {};
