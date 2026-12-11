import { ServerYvee } from "yvee/server";
import { appId, base, Home, Deep, Lazy } from "./routes";
type Asset = { file: string; immutable: boolean; sha256: string };
type Manifest = { version: number; base: string; browserEntry: string; stylesheets: string[]; assets: Record<string,Asset> };
const generation = new URL("../", import.meta.url);
const manifest: Manifest = await Bun.file(new URL("manifest.json", generation)).json();
if (manifest.version !== 1 || manifest.base !== base) throw Error("Incompatible build manifest");
const app = new ServerYvee({ id: appId, base, client: manifest.browserEntry });
app.head({ css: manifest.stylesheets });
const renderer = app.register(Home, Deep, Lazy).server();
const prefix = base === "/" ? "" : base;
const server = Bun.serve({
  hostname: "127.0.0.1", port: Number(process.env.PORT ?? 3000),
  async fetch(request) {
    const pathname = new URL(request.url).pathname;
    const head = request.method === "HEAD";
    if (!head && request.method !== "GET") return new Response(null, { status: 405, headers: { allow: "GET, HEAD" } });
    if (Object.hasOwn(manifest.assets, pathname)) {
      const asset = manifest.assets[pathname]!;
      const file = Bun.file(new URL(asset.file, generation)), etag = '"' + asset.sha256 + '"';
      const headers = { "content-type": file.type, "cache-control": asset.immutable ? "public, max-age=31536000, immutable" : "no-cache", etag };
      const validators = (request.headers.get("if-none-match") ?? "").split(",").map(s => s.trim().replace(/^W\//,""));
      if (validators.includes(etag) || validators.includes("*")) return new Response(null, { status: 304, headers });
      return new Response(head ? null : file, { headers: { ...headers, "content-length": String(file.size) } });
    }
    if ((prefix && pathname !== prefix && !pathname.startsWith(prefix + "/")) || pathname.startsWith(prefix + "/assets/"))
      return new Response(null, { status: 404, headers: { "cache-control": "no-store" } });
    const { html, status } = await renderer.withStatus({ url: request.url, signal: request.signal });
    return new Response(head ? null : html, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" } });
  },
});
console.log("Listening on " + server.url);
