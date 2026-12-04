// @docs-example source=docs/scopes.md fence=1 part=main
// @docs-example-body-start
// main.ts — registration, before constructing pages/services
import { Scope, State } from "yvee";

export const scopes = Scope.register({
  app: {
    count: State(0),
    title: "My app",
  },
});

const appValues = scopes.use("app"); // inferred keys and value types
appValues.count.value++;
// @docs-example-body-end

export {};
