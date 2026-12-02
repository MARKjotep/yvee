import type { Guard } from "../guards";
import type { Page } from "../pages/page";
import { normalizePath } from "../routing/path";
import type { ServerRequest, ServerOptions, ServerRenderer } from "../rendering/server";
import { createAppServer } from "./server";
import { YveeAppCore } from "./core";
import type { ServerYveeOptions } from "./types";

/** Server-focused app facade with request-scoped rendering and cleanup. */
export class ServerYvee<
  TData extends Record<string, unknown> = Record<string, unknown>,
> extends YveeAppCore<TData, ServerYvee<TData>> {
  private readonly makeServer: ReturnType<typeof createAppServer<TData, ServerYvee<TData>>>;

  constructor(options: ServerYveeOptions = {}) {
    const id = options.id ?? Math.random().toString(36).slice(2, 9);
    const base = normalizePath(options.base ?? "/");
    super(id, base);
    this.bindApp(this);
    this.head({
      base: [{ href: base === "/" ? "/" : `${base}/` }],
      meta: [
        { charset: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1.0" },
      ],
      script: [{ type: "module", src: resolveClientEntry(options.client ?? ".") }],
      ...(options.index ? { js: options.index } : {}),
    });
    this.makeServer = createAppServer<TData, ServerYvee<TData>>(this, this);
  }

  use(...guards: Guard<ServerYvee<TData>, Page<TData>, TData>[]) {
    return super.use(...guards);
  }

  server(options: ServerOptions<TData> = {}): ServerRenderer<TData> {
    return this.makeServer(options);
  }

  renderHTML(
    url: ServerRequest<TData>["url"],
    options: Omit<ServerRequest<TData>, "url"> = {},
  ): Promise<string> {
    return this.server()({ ...options, url });
  }
}

function resolveClientEntry(client: string) {
  const path = client.startsWith("/") || client.startsWith(".")
    ? client
    : `/${client}`;
  return /\.js(?:[?#]|$)/i.test(path)
    ? path
    : `${path.replace(/\/+$/, "")}/index.js`;
}
