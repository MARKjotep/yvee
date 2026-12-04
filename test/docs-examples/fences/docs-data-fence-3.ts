// @docs-example source=docs/data.md fence=3 part=main
import { Yvee } from "yvee";
const app = new Yvee({ id: "docs-example" });
// @docs-example-body-start
import { local } from "yvee";

const theme = local.versioned("theme", {
  version: 2,
  validate: (value): value is { dark: boolean } =>
    typeof value === "object" &&
    value !== null &&
    "dark" in value &&
    typeof value.dark === "boolean",
  fallback: () => ({ dark: false }),
  migrations: { 2: (previous) => ({ dark: previous === "dark" }) },
});

const preference = theme.get();
theme.set({ dark: true });
const stop = theme.watch(
  (change) => console.log(change.newValue),
  { scope: app.resources },
);
// @docs-example-body-end

export {};
