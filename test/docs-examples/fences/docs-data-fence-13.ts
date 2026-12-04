// @docs-example source=docs/data.md fence=13 part=main
// @docs-example-body-start
import { local, State, Yvee } from "yvee";

interface Preferences {
  theme: "light" | "dark";
}

const isPreferences = (value: unknown): value is Preferences =>
  typeof value === "object" && value !== null && "theme" in value
  && (value.theme === "light" || value.theme === "dark");

const preferences = State<Preferences>({ theme: "light" });
const app = new Yvee({ id: "preferences" });
// Bind `preferences` into the app's initial view with the server-side default.

// Run on a page with a matching <main id="preferences"> after server markup is present.
await app.render();
const saved = local.get("preferences", isPreferences).value;
if (saved !== undefined) preferences.value = saved;
// @docs-example-body-end

export {};
