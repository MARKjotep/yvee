// @docs-example source=docs/identity.md fence=2 part=main
// @docs-example-body-start
import { State, shallowEqual } from "yvee";

const original = { name: "Ada" };
const profile = State(original);
const sameReference = profile.value === original; // true
const snapshot = profile.clone; // structured copy

profile.value.name = "Grace"; // no assignment, so no notification
profile.value = { ...profile.value, name: "Lin" }; // new reference: notify

const flat = State({ page: 1 }, { equals: shallowEqual });
// @docs-example-body-end

export {};
