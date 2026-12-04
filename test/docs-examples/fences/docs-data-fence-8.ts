// @docs-example source=docs/data.md fence=8 part=main
// @docs-example-body-start
import { readCookie } from "yvee";

const token = readCookie("csrf_token"); // string | undefined
// @docs-example-body-end

export {};
