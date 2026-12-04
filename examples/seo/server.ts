import { createGuard, Methods, Rossa, route, staticFiles, type ctx } from "rossa";
import type AppEntry from "./index";
import { basePath, clientPath, publicOrigin, underBase } from "./client-config";
import { mkdtemp } from "node:fs/promises";
import { join } from "node:path";
import { buildBrowserClient } from "../shared/build-browser-client";

const port = Number(Bun.env.YVEE_SEO_PORT ?? 3872);
const buildDirectory = await mkdtemp(join(Bun.env.TMPDIR ?? "/tmp", "yvee-seo-example-"));

const clientBuild = await buildBrowserClient({
  appDirectory: import.meta.dir,
  out: buildDirectory,
  entryName: "index.js",
  minify: { identifiers: true, whitespace: true, syntax: true },
  define: {
    "process.env.YVEE_SEO_BASE_PATH": basePath,
    "process.env.YVEE_PUBLIC_ORIGIN": publicOrigin,
  },
});
if (!clientBuild.success) {
  const diagnostics = clientBuild.logs.map(log => log.message).join("\n");
  throw new Error(`SEO client build failed${diagnostics ? `:\n${diagnostics}` : "."}`);
}
const clientEntry = clientBuild.outputs.find(output =>
  output.kind === "entry-point" && output.path.endsWith("/index.js"),
);
if (!clientEntry) throw new Error("SEO client build did not emit index.js");

const { default: renderPage } = (await import(
  new URL(clientEntry.path, import.meta.url).href
)) as { default: typeof AppEntry };

async function render(request: Request): Promise<Response> {
  const { html, status } = await renderPage.withStatus({
    url: request.url,
    signal: request.signal,
  });
  return new Response(html, {
    status,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}

class RenderPage extends Methods {
  get({ req }: ctx) { return render(req.request); }
}
@route("/")
class Home extends RenderPage {}
@route("/articles/:slug")
class Article extends RenderPage {}
@route("/products/:slug")
class Product extends RenderPage {}
@route("/guides")
class Guides extends RenderPage {}

const server = new Rossa({ basePath: basePath === "/" ? "" : basePath });
server.register(Home, Article, Product, Guides);
server.use(staticFiles({ prefix: clientPath, root: buildDirectory }));
server.use(staticFiles({ prefix: underBase("/assets"), root: `${import.meta.dir}/public/assets` }));
server.use(createGuard(async ({ req }, next) => {
  const path = req.url.pathname;
  const pagePath = basePath !== "/" && path.startsWith(`${basePath}/`)
    ? path.slice(basePath.length)
    : path === basePath ? "/" : path;
  const knownPath = pagePath === "/" || /^\/articles\/[^/]+$/.test(pagePath);
  const staticPath = [clientPath, underBase("/assets")].some(prefix =>
    path === prefix || path.startsWith(`${prefix}/`),
  );
  if (req.method === "GET" && !req.isWSS && !knownPath && !staticPath) return render(req.request);
  return next();
}, { id: "seo-example-page-fallback" })());

server.serve({ hostname: "127.0.0.1", port });
