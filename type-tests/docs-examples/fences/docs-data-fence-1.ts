// @docs-example source=docs/data.md fence=1 part=main
// @docs-example-body-start
import { local, session } from "yvee";

local.set("theme", "dark");
const theme = local.get("theme", "light").value;

local.get("theme", "light").set("dark").save();

session.set("draft", { title: "Untitled" });
const hasDraft = session.has("draft");
session.remove("draft");
// @docs-example-body-end

export {};
