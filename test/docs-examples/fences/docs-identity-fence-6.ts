// @docs-example source=docs/identity.md fence=6 part=main
// @docs-example-body-start
import type { JSX } from "yvee/jsx-runtime";

declare global {
  interface GlobalEventHandlersEventMap {
    "value-change": CustomEvent<{ value: string }>;
  }
}

const valueChange: NonNullable<JSX.IntrinsicElements["button"]["on"]> = {
  "value-change": function (event) {
    this.dataset.value = event.detail.value;
  },
};

void valueChange;
export {};
// @docs-example-body-end
