import { createServerRenderer, type ServerOptions, type ServerRenderer } from "../rendering/server";
import type { Guard } from "../guards";
import type { Page } from "../pages/page";
import type { Layout } from "./types";
import type { Constructor, RouteBook } from "../routing/routes";
import type { HeadConfig } from "../rendering/head/config";

interface ServerCore<TData extends Record<string, unknown>, TApp> {
  id: string;
  values: HeadConfig;
  routes: RouteBook;
  pageErrors: Map<number, Constructor<Page>>;
  globalGuards: Guard<TApp, Page<TData>, TData>[];
  data: TData;
  layout: Layout | undefined;
}

/** Create a request renderer from the current app configuration snapshot. */
export function createAppServer<TData extends Record<string, unknown>, TApp>(
  core: ServerCore<TData, TApp>,
  app: TApp,
): (options?: ServerOptions<TData>) => ServerRenderer<TData> {
  return (options = {}) => createServerRenderer(
    {
      id: core.id,
      defaults: core.values,
      routes: core.routes,
      errors: core.pageErrors,
      guards: core.globalGuards as Guard<any, any, any>[],
      data: core.data,
      ...(core.layout ? { layout: core.layout } : {}),
      app,
    },
    options,
  );
}
