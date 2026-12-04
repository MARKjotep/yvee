// @docs-example source=docs/scopes.md fence=2 part=main
// @docs-example-body-start
// counter.service.ts
import { Scope, type IStateful } from "yvee";

type AppScope = { count: IStateful<number>; title: string };

export function increment() {
  const app = Scope.use<AppScope>("app");
  app.count.value++;
}
// @docs-example-body-end

export {};
