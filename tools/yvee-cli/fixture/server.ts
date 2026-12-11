import { ServerYvee } from "yvee/server";
import { base, appId, Deep, Lazy } from "./routes";
import { fileURLToPath } from "node:url";
import stylesheetHref from "./style.css";
type Entry = { file: string; immutable: boolean };
type Manifest = { version: number; base: string; browserEntry: string; stylesheets: string[]; assets: Record<string, Entry> };
const root = new URL("../", import.meta.url);
const manifest: Manifest = await Bun.file(new URL("manifest.json", root)).json();
if (manifest.version !== 1 || manifest.base !== base) throw new Error("Incompatible app manifest");
const app = new ServerYvee({ base, id: appId, client: manifest.browserEntry });
app.head({ link: [{ rel: "stylesheet", href: stylesheetHref }] });
const render = app.register(Deep, Lazy).server();
const prefix = base === "/" ? "" : base;
const server = Bun.serve({ hostname: "127.0.0.1", port: Number(process.env.PORT || 0), async fetch(request) {
  const url = new URL(request.url);
  const pathname = url.pathname;
  if (Object.hasOwn(manifest.assets, pathname)) {
    const asset = manifest.assets[pathname]!;
    const file = Bun.file(fileURLToPath(new URL(asset.file, root)));
    return new Response(file, { headers: { "cache-control": asset.immutable ? "public, max-age=31536000, immutable" : "no-cache" } });
  }
  if ((prefix && pathname !== prefix && !pathname.startsWith(prefix + "/")) || pathname.startsWith(prefix + "/assets/"))
    return new Response("Not found", { status: 404 });
  const { html, status } = await render.withStatus({ url: request.url, signal: request.signal });
  return new Response(html, { status, headers: { "content-type": "text/html; charset=utf-8" } });
} });
console.log("YVEE_SERVER_ONLY_SENTINEL " + server.url);
