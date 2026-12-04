// @docs-example source=docs/data.md fence=5 part=main
import type { IndexedDatabase } from "yvee";
import { Yvee } from "yvee";
const app = new Yvee({ id: "docs-example" });
declare const db: IndexedDatabase;
// @docs-example-body-start
app.resources.own(db);
// @docs-example-body-end

export {};
