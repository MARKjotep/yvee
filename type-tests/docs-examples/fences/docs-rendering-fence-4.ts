// @docs-example source=docs/rendering.md fence=4 part=main
// @docs-example-body-start
import { $ } from "yvee";

const panel = $("#details");
panel?.add("is-open");
panel?.attr.set({ "aria-expanded": true });
// @docs-example-body-end

export {};
