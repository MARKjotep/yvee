import {
  createGuard,
  Methods,
  Rossa,
  route,
  staticFiles,
  type ctx,
} from "rossa";
import type AppEntry from "./index";
import { createRequestData, handlePayloadPost } from "./data";
import { ChatSocket } from "./chat/server";
import {
  basePath,
  clientDirectory,
  clientName,
  underBase,
} from "./client-config";
import { mkdtemp } from "node:fs/promises";
import { join } from "node:path";
import { buildBrowserClient } from "../shared/build-browser-client";

const port = Number(Bun.env.YVEE_BUN_PORT ?? 3847);
const productionBuild = Bun.env.YVEE_BUN_PRODUCTION === "1";
const publicOrigin = Bun.env.YVEE_PUBLIC_ORIGIN ?? "https://example.test";
const buildDirectory = await mkdtemp(
  join(Bun.env.TMPDIR ?? "/tmp", "yvee-bun-client-"),
);

// Keep generated output outside the example tree.
const clientBuild = await buildBrowserClient({
  appDirectory: import.meta.dir,
  out: buildDirectory,
  entryName: `${clientName}.js`,
  minify: {
    identifiers: productionBuild,
    whitespace: productionBuild,
    syntax: productionBuild,
  },
  development: !productionBuild,
  define: {
    "process.env.YVEE_BUN_BASE_PATH": basePath,
    "process.env.YVEE_PUBLIC_ORIGIN": publicOrigin,
  },
});
if (!clientBuild.success) {
  const diagnostics = clientBuild.logs.map((log) => log.message).join("\n");
  throw new Error(
    `Demo client build failed${diagnostics ? `:\n${diagnostics}` : "."}`,
  );
}
const clientEntry = clientBuild.outputs.find(
  (output) =>
    output.kind === "entry-point" && output.path.endsWith(`/${clientName}.js`),
);
if (!clientEntry)
  throw new Error(`Demo client build did not emit ${clientName}.js`);
const { default: renderPage } = (await import(
  new URL(clientEntry.path, import.meta.url).href
)) as { default: typeof AppEntry };

async function render(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const data = createRequestData(`${url.pathname}${url.search}`);
  const { html, status } = await renderPage.withStatus({
    url: request.url,
    data,
    signal: request.signal,
  });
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
@route("/features")
class Features extends RenderPage {}
@route("/studio")
class Studio extends RenderPage {}
@route("/metadata")
class Metadata extends RenderPage {}
@route("/async-dom")
class AsyncDom extends RenderPage {}
@route("/dashboard")
class Dashboard extends RenderPage {}
@route("/tasks")
class Tasks extends RenderPage {}
@route("/missing-page")
class MissingPage extends RenderPage {}
@route("/articles/:slug")
class Article extends RenderPage {}

@route("/api/ssr-payload")
class Payload extends Methods {
  async post({ req }: ctx) {
    return handlePayloadPost(req.request);
  }
}

const server = new Rossa({
  basePath: basePath === "/" ? "" : basePath,
  logError: true,
});
server.register(
  Home,
  Features,
  Studio,
  Metadata,
  AsyncDom,
  Dashboard,
  Tasks,
  MissingPage,
  Article,
  Payload,
);
server.registerWSS(ChatSocket);

server.use(
  createGuard(
    async ({ req, res }, next) => {
      if (!req.isWSS) return next();
      const origin = req.header("origin");
      if (origin && origin !== req.url.origin) return res.null(403);
      return next();
    },
    { id: "demo-websocket-origin" },
  )(),
);

// Explicit public roots keep static file serving within the example and build directories.
server.use(
  staticFiles({ prefix: `/${clientDirectory}`, root: buildDirectory }),
);
server.use(
  staticFiles({
    prefix: underBase("/styles"),
    root: `${import.meta.dir}/styles`,
  }),
);
server.use(
  staticFiles({
    prefix: underBase("/assets"),
    root: `${import.meta.dir}/public/assets`,
  }),
);

// Rossa dispatches known routes first; an unmatched page URL is rendered by Yvee's 404 route.
server.use(
  createGuard(
    async ({ req }, next) => {
      const requestedPath = req.url.pathname;
      const pagePath =
        basePath !== "/" && requestedPath.startsWith(`${basePath}/`)
          ? requestedPath.slice(basePath.length)
          : requestedPath === basePath
            ? "/"
            : requestedPath;
      const knownPath =
        pagePath === "/" ||
        [
          "/features",
          "/studio",
          "/metadata",
          "/async-dom",
          "/dashboard",
          "/tasks",
          "/missing-page",
        ].includes(pagePath) ||
        /^\/articles\/[^/]+$/.test(pagePath) ||
        pagePath === "/api/ssr-payload";
      const isStaticMount = ["/client", "/styles", "/assets"].some((prefix) => {
        const mountedPath = underBase(prefix);
        return (
          requestedPath === mountedPath ||
          requestedPath.startsWith(`${mountedPath}/`)
        );
      });
      if (req.method === "GET" && !req.isWSS && !knownPath && !isStaticMount)
        return render(req.request);
      return next();
    },
    { id: "yvee-page-fallback" },
  )(),
);

server.serve(
  {
    hostname: "127.0.0.1",
    port,
    ...(Bun.env.YVEE_TEST_READY === "1"
      ? {
          fn: (_port, boundServer) => {
            console.log(`YVEE_READY ${boundServer.url.href}`);
          },
        }
      : {}),
  },
  { maxPayloadLength: 8192, publishToSelf: true },
);
