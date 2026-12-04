// @docs-example source=docs/rendering.md fence=5 part=main
// @docs-example-body-start
import { Yvee } from "yvee";
import { app } from "./app";

const renderPage = app.server({ id: "app-root" });
const html = await renderPage({ url: "/users/42" });
// @docs-example-body-end

export {};
