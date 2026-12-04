// @docs-example source=docs/scopes.md fence=3 part=main
// @docs-example-body-start
import { Field, type IStateful } from "yvee";

type AppScope = { count: IStateful<number>; title: string };
const appFields = Field.use<AppScope>("app");

class Counter {
  @appFields.count count!: IStateful<number>;
  @appFields.title title!: string;

  increment() {
    this.count.value++;
  }
}
// @docs-example-body-end

export {};
