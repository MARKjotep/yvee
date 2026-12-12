// Materialized into disposable consumer directories; this repository's path aliases never apply.
export const shared = {
  "tsconfig.json": JSON.stringify({ compilerOptions: {
    strict: true, jsx: "react-jsx", jsxImportSource: "yvee", paths: { "@/*": ["./src/*"] },
  } }),
  "src/app.ts": `import css from "./base.css";
export const base = __YVEE_BASE__;
export const prefix = base === "/" ? "" : base;
export const options = { id: "benchmark", base };
export const globalHead = { link: [{ rel: "stylesheet", href: css }] };`,
  "src/base.css": "body{margin:0;font-family:system-ui}",
  "src/pages/deep/page.css": ".probe{color:rgb(21,72,108)}",
  "src/pages/deep/page.route.tsx": `import { Page, State, route } from "yvee/browser";
import css from "./page.css";
export class Deep extends Page {
  count = State(0);
  rows = State([{ id: "one" }, { id: "two" }]);
  regionParam = "tab";
  defaultRegion = "overview";
  regions = { overview: () => import("./overview"), details: () => import("./details") };
  regionGuards = { details: [() => ({ kind: "allow" as const })] };
  head() { return { title: "Packed route", link: [{ rel: "stylesheet", href: css }] }; }
  body() { return import("./page.view"); }
}
route("/nested/deep")(Deep);`,
  "src/pages/deep/page.view.tsx": `import { keyed } from "yvee/browser";
import { prefix } from "@/app";
import type { Deep } from "./page.route";
export default function View({ page }: { page: Deep }) {
  return <main class="probe">
    <button on={{ click: () => { page.count.value++; } }}>Count: {page.count}</button>
    <ul>{keyed(page.rows, { key: row => row.id, render: ({item}) => <li>{item.value.id}</li> })}</ul>
    <section>{page.regionContent}</section>
    <a href={prefix + "/nested/deep?tab=details"}>Switch region</a>
  </main>;
}`,
  "src/pages/deep/overview.tsx": `export default function Overview() { return <h1>First region</h1>; }`,
  "src/pages/deep/details.tsx": `export default function Details() { return <h1>Second region</h1>; }`,
};
const commonImports = `import { options, prefix, globalHead } from "@/app";
import { Deep } from "@/pages/deep/page.route";`;

export function fixture(mode: "mirrored-universal" | "split") {
  const split = mode === "split";
  const files: Record<string, string> = {
    ...shared,
    "yvee.config.json": JSON.stringify({
      browserEntry: "src/index.ts", outputMode: mode, css: "file",
      ...(split ? { serverEntry: "server/index.ts" } : {}),
    }),
    "src/index.ts": commonImports + (split ? `
import { BrowserYvee } from "yvee/browser";
const app = new BrowserYvee(options);
app.head(globalHead);
await app.register(Deep).mount({ hydrate: true });` : `
import { Yvee } from "yvee";
const app = new Yvee({ ...options, client: prefix + "/index.js" });
app.head(globalHead);
export default app.register(Deep).render({ hydrate: true });`),
  };
  if (split) files["server/index.ts"] = commonImports + `
import { ServerYvee } from "yvee/server";
const { browserEntry } = await Bun.file(new URL("../manifest.json", import.meta.url)).json();
const app = new ServerYvee({ ...options, client: browserEntry });
app.head(globalHead);
export default app.register(Deep).server();`;
  return files;
}
