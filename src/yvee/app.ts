import { DisposalScope } from "@/core/disposal.core";
import { State, type IStateful } from "@/core/core.core";
import type { HeadResult } from "./rendering/head/config";
import { BrowserAppSupport } from "./app/browser";
import { YveeAppCore } from "./app/core";
import { createAppServer } from "./app/server";
import type { Layout, MountOptions, YveeOptions } from "./app/types";
import type { Page } from "./pages/page";
import type { Guard } from "./guards";
import { normalizePath, toURL, type YveeURL } from "./routing/path";
import type { Transport } from "./routing/routes";
import type {
  ServerOptions,
  ServerRequest,
  ServerRenderer,
} from "./rendering/server";
import { SocketHub } from "./platform/websocket";

export type { Layout, LayoutContext } from "./app/types";
export type { YveeOptions, MountOptions } from "./app/types";
export type { SiteAnalyticsEvent, SiteAnalyticsCallback } from "./analytics";

/**
 * The value returned by `render()` can be called on a server to create HTML.
 * In a browser it also behaves like the mount promise for backwards-compatible
 * client startup (`app.render().then(...)`).
 */
export type RenderResult<T extends Record<string, unknown>> =
  ServerRenderer<T> & Promise<() => void> & {
    /**
     * The Yvee instance that produced this renderer; call `listPaths()` or
     * `listRoutes()` on it from bundles, tests, and static-export tooling.
     */
    readonly app: Yvee<T>;
  };

export class Yvee<
  T extends Record<string, unknown> = Record<string, unknown>,
> extends YveeAppCore<T, Yvee<T>> {
  readonly url: IStateful<YveeURL>;
  readonly loading: IStateful<boolean>;
  readonly socket: SocketHub;
  private readonly hasGeneratedId: boolean;
  readonly history: {
    navigate: (path: string | YveeURL, state?: Record<string, unknown>) => void;
    replace: (path: string | YveeURL, state?: Record<string, unknown>) => void;
    back: () => void;
    forward: () => void;
  };

  resources = new DisposalScope();
  private readonly root: IStateful<unknown[]>;
  private readonly browser: BrowserAppSupport<T, Yvee<T>>;
  private readonly makeServer: ReturnType<typeof createAppServer<T, Yvee<T>>>;
  onError?: (error: unknown, url: YveeURL) => void;

  constructor(options: YveeOptions = {}) {
    const hasGeneratedId = options.id === undefined;
    const id = options.id ?? Math.random().toString(36).slice(2, 9);
    const base = normalizePath(options.base ?? "/");
    super(id, base);
    this.hasGeneratedId = hasGeneratedId;
    this.bindApp(this);
    this.url = State(toURL("/"));
    this.loading = State(false);
    this.root = State<unknown[]>([], { onError() {} });
    this.socket = new SocketHub(this);

    this.head({
      base: [{ href: base === "/" ? "/" : `${base}/` }],
      meta: [
        { charset: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1.0" },
      ],
      script: [{ type: "module", src: resolveClientEntry(options.client ?? ".") }],
      ...(options.index ? { js: options.index } : {}),
    });

    this.browser = new BrowserAppSupport<T, Yvee<T>>(
      this,
      this,
      this.root,
      (url, signal, error) => this.load(url, signal, error),
      { base, history: options.history ?? true, hasGeneratedId },
      {
        onLoading: loading => { this.loading.value = loading; },
        onError: (error, url) => {
          if (this.onError) this.onError(error, url);
          else console.error("Yvee page transition failed");
        },
        onMount: () => {
          if (this.resources.disposed) this.resources = new DisposalScope();
        },
        onUnmount: () => {
          const errors: unknown[] = [];
          try { this.resources.dispose(); } catch (error) { errors.push(error); }
          try { this.socket.closeAll(); } catch (error) { errors.push(error); }
          if (errors.length) throw new AggregateError(errors, "Owned app resources failed to close.");
        },
      },
      () => this.getAnalyticsCallback(),
    );
    this.history = {
      navigate: (path, state) => this.browser.client.navigate(path, state),
      replace: (path, state) => this.browser.client.navigate(path, state, true),
      back: () => this.browser.client.back(),
      forward: () => this.browser.client.forward(),
    };
    this.makeServer = createAppServer<T, Yvee<T>>(this, this);
  }

  Main(layout?: Layout) {
    return super.Main(layout);
  }

  use(...guards: Guard<Yvee<T>, Page<T>, T>[]) {
    return super.use(...guards);
  }

  head(value: HeadResult) {
    super.head(value);
    return this;
  }

  route(path: string) {
    return super.route(path);
  }

  error(code: number, controller: import("./routing/routes").Constructor<Page>) {
    return super.error(code, controller);
  }

  register(...controllers: import("./routing/routes").Constructor[]) {
    return super.register(...controllers);
  }

  listRoutes(transport?: Transport) {
    return super.listRoutes(transport);
  }

  listPaths() {
    return super.listPaths();
  }

  /** Render a concrete route URL to a complete HTML document without mounting. */
  renderHTML(
    url: ServerRequest<T>["url"],
    options: Omit<ServerRequest<T>, "url"> = {},
  ): Promise<string> {
    return this.server()({ ...options, url });
  }

  render(options: MountOptions<T> = {}): RenderResult<T> {
    const { renderer, mount } = this.browser.render(options, this.server.bind(this));
    const callable = Object.assign(
      (request: ServerRequest<T>) => renderer(request),
      { withStatus: renderer.withStatus },
    );
    return Object.assign(callable, {
      then: mount.then.bind(mount),
      catch: mount.catch.bind(mount),
      finally: mount.finally.bind(mount),
      app: this as Yvee<T>,
    }) as RenderResult<T>;
  }

  dispose() {
    this.browser.dispose();
  }

  server(options: ServerOptions<T> = {}): ServerRenderer<T> {
    return this.makeServer(options);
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
