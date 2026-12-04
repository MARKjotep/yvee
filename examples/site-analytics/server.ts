import {
  createGuard,
  Methods,
  Rossa,
  route,
  staticFiles,
  type ctx,
} from "rossa";
import type AppEntry from "./index";
import {
  createPageViewCollector,
  recordHtmlGet,
} from "../yvee-bun/site-analytics/collector";
import { basePath, clientPath, enabled, underBase } from "./client-config";
import { buildClient } from "./build-client";
import { join } from "node:path";

const port = Number(Bun.env.YVEE_ANALYTICS_PORT ?? 3873);
const origin = Bun.env.YVEE_ANALYTICS_ORIGIN ?? `http://127.0.0.1:${port}`;
const dbPath =
  Bun.env.YVEE_ANALYTICS_DB ??
  join(import.meta.dir, ".data", "analytics.sqlite");
const buildDirectory = await buildClient({ enabled, basePath });
const renderPage = (await import(
  new URL(`${buildDirectory}/index.js`, import.meta.url).href
)) as { default: typeof AppEntry };
const collect = createPageViewCollector({
  enabled,
  origin,
  routes: ["/", "/articles/:slug", "/events/signup", "/events/product"],
  dbPath,
});

async function render(request: Request): Promise<Response> {
  const { html, status } = await renderPage.default.withStatus({
    url: request.url,
    signal: request.signal,
  });
  if (enabled && request.method === "GET" && status < 400)
    recordHtmlGet(dbPath);
  return new Response(html, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

class RenderPage extends Methods {
  get({ req }: ctx) {
    return render(req.request);
  }
}
@route("/")
class Home extends RenderPage {}
@route("/articles/:slug")
class Article extends RenderPage {}
@route("/events/signup")
class SignupEvent extends RenderPage {}
@route("/events/product")
class ProductEvent extends RenderPage {}
@route("/analytics")
class Analytics extends Methods {
  post({ req }: ctx) {
    return collect(req.request);
  }
}

const server = new Rossa({ basePath: basePath === "/" ? "" : basePath });
server.register(Home, Article, SignupEvent, ProductEvent, Analytics);
server.use(staticFiles({ prefix: clientPath, root: buildDirectory }));
server.use(
  createGuard(
    async ({ req }, next) => {
      const path = req.url.pathname;
      const pagePath =
        basePath !== "/" && path.startsWith(`${basePath}/`)
          ? path.slice(basePath.length)
          : path === basePath
            ? "/"
            : path;
      const knownPath =
        pagePath === "/" ||
        /^\/articles\/[^/]+$/.test(pagePath) ||
        pagePath === "/events/signup" ||
        pagePath === "/events/product" ||
        pagePath === "/analytics";
      const isClientPath =
        path === clientPath || path.startsWith(`${clientPath}/`);
      if (req.method === "GET" && !req.isWSS && !knownPath && !isClientPath)
        return render(req.request);
      return next();
    },
    { id: "site-analytics-page-fallback" },
  )(),
);

server.serve({ hostname: "127.0.0.1", port });
