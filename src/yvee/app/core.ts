import type { Guard } from "../guards";
import { HeadDefaults, type HeadResult } from "../rendering/head/config";
import { loadPage, type PageLoad } from "../client/load-page";
import type { Page } from "../pages/page";
import { normalizePath, type YveeURL } from "../routing/path";
import { RouteBook, errorStatus, routeMetadata, type Constructor, type Transport } from "../routing/routes";
import type { Layout } from "./types";
import type { SiteAnalyticsCallback } from "../analytics";

const appByCore = new WeakMap<object, unknown>();

/** Platform-neutral route, guard, head and loading support for app facades. */
export class YveeAppCore<
  TData extends Record<string, unknown> = Record<string, unknown>,
  TApp = unknown,
> extends HeadDefaults {
  readonly id: string;
  readonly routes: RouteBook;
  data = {} as TData;

  /** @internal */
  readonly pageErrors = new Map<number, Constructor<Page>>();
  /** @internal */
  readonly globalGuards: Guard<TApp, Page<TData>, TData>[] = [];
  /** @internal */
  layout: Layout | undefined;
  private analyticsCallback?: SiteAnalyticsCallback;

  constructor(id: string, base = "/") {
    super();
    this.id = id;
    this.routes = new RouteBook(normalizePath(base));
  }

  /** @experimental Register the page-view receiver; a later call replaces it. */
  analytics(callback: SiteAnalyticsCallback): this {
    this.analyticsCallback = callback;
    return this;
  }

  /** @internal Receiver lookup used when a mount-scoped sink consumes a receipt. */
  protected getAnalyticsCallback() {
    return this.analyticsCallback;
  }

  /** Bind the public facade used in guard contexts and hydration ownership. */
  protected bindApp(app: TApp) {
    appByCore.set(this, app);
  }

  Main(layout?: Layout) {
    this.layout = layout;
    return this;
  }

  use(...guards: Guard<TApp, Page<TData>, TData>[]) {
    this.globalGuards.push(...guards);
    return this;
  }

  head(value: HeadResult) {
    super.head(value);
    return this;
  }

  route(path: string) {
    return <C extends Constructor<Page>>(controller: C) => {
      this.routes.add(path, controller);
      return controller;
    };
  }

  error(code: number, controller: Constructor<Page>) {
    this.pageErrors.set(code, controller);
    return this;
  }

  register(...controllers: Constructor[]) {
    for (const controller of controllers) {
      const status = errorStatus(controller);
      if (status !== undefined)
        this.error(status, controller as Constructor<Page>);
      for (const metadata of routeMetadata(controller)) {
        this.routes.add(metadata.path, controller, metadata.transport);
      }
    }
    return this;
  }

  listRoutes(transport?: Transport) {
    return this.routes.all(transport);
  }

  /** Page paths including the base, with parameter names used as sample values. */
  listPaths(): string[] {
    return [...new Set(this.routes.all("page").map(({ path }) =>
      path.split("/").map(segment =>
        segment.startsWith(":") ? segment.slice(1) : segment,
      ).join("/"),
    ))];
  }

  protected load(url: YveeURL, signal: AbortSignal, error?: number): Promise<PageLoad> {
    return loadPage({
      app: appByCore.get(this) as TApp,
      routes: this.routes,
      globalGuards: this.globalGuards,
      errors: this.pageErrors,
      url,
      data: this.data,
      ...(error === undefined ? {} : { error }),
      signal,
    });
  }
}
