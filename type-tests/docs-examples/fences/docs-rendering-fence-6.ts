// @docs-example source=docs/rendering.md fence=6 part=main
// value, bound distinctly from the named `app` export this module provides.
// @docs-example-body-start
import { app as application } from "./app";

const renderer = application.render();
export default renderer;
export const app = renderer.app;
// @docs-example-body-end

export {};
