// @docs-example source=docs/routing.md fence=7 part=main
// @docs-example-body-start
import { readReturnTo } from "yvee";

const returnTo = readReturnTo(window.location.href) ?? "/account";
// @docs-example-body-end

export {};
