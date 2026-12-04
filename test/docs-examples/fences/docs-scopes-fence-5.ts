// @docs-example source=docs/scopes.md fence=5 part=main
// @docs-example-body-start
import { Stored } from "yvee";

const config = new Stored({ api: { url: "/api" } }, { dev: true });
config.bind({ api: { url: "/v2" } }); // Ignored: "api" is already bound.
config.set("api", "url", "/v2");
const api = config.safe("api");
// @docs-example-body-end

export {};
