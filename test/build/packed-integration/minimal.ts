import { State } from "yvee";
import { jsx } from "yvee/jsx-runtime";

export const count = State(1);
export const view = jsx("output", { children: count.value });

if (count.value !== 1 || !view) throw new Error("minimal state/JSX consumer failed");
