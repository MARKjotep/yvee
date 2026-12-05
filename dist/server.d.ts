/// <reference path="./assets.d.ts" />
import { Y as YveeAppCore, cb as ServerYveeOptions, G as Guard, P as Page, X as RouteEntry } from './chunks/core.d-DCthk9B4.js';
export { C as Constructor, b as ContextGuard, c as DOM, d as DOMAttr, e as DOMComponent, f as DOMContext, g as Derived, D as DisposalScope, F as FailurePage, h as GuardApp, i as GuardContext, j as GuardContextInput, k as GuardFactory, l as GuardFallback, m as GuardPredicate, n as GuardRedirect, o as GuardRejection, p as GuardResult, H as HeadConfig, q as HeadResult, I as IStateful, K as KeyedList, r as KeyedListKey, s as KeyedListOptions, t as KeyedListSource, u as KeyedRow, L as Layout, v as MissingPage, w as PageFetchContext, R as Ref, x as RegionCache, y as RegionChromeContext, z as RegionChromeLoader, A as RegionChromeModule, E as RegionEnterContext, J as RegionGuard, N as RegionGuardContext, O as RegionLeaveContext, Q as RegionLevel, S as RegionLevelMetadata, T as RegionLevelOptions, U as RegionLoader, V as RegionModule, W as RouteBook, Z as Seo, _ as SeoProps, $ as SiteAnalyticsCallback, a0 as SiteAnalyticsEvent, a1 as State, a2 as StateHook, a3 as Transport, a as YveeURL, a4 as allGuards, a5 as buildReturnTo, a6 as createGuard, a7 as defaultViewFor, a8 as dom, a9 as error, aa as frag, ab as interpolate, ac as keyed, ad as normalizePath, ae as page, af as paramsGuard, ag as readReturnTo, ah as regionLevel, ai as regionLevelIds, aj as regionTree, ak as requireGuard, al as route, am as toURL, an as use, ao as whenGuard } from './chunks/core.d-DCthk9B4.js';
import { b as ServerOptions, S as ServerRenderer, a as ServerRequest } from './chunks/server.d-D2Rt5BlG.js';
export { c as ServerDataContext, d as ServerOutputLimitError, e as ServerStatusResult } from './chunks/server.d-D2Rt5BlG.js';

/** Server-focused app facade with request-scoped rendering and cleanup. */
declare class ServerYvee<TData extends Record<string, unknown> = Record<string, unknown>> extends YveeAppCore<TData, ServerYvee<TData>> {
    private readonly makeServer;
    constructor(options?: ServerYveeOptions);
    use(...guards: Guard<ServerYvee<TData>, Page<TData>, TData>[]): this;
    server(options?: ServerOptions<TData>): ServerRenderer<TData>;
    renderHTML(url: ServerRequest<TData>["url"], options?: Omit<ServerRequest<TData>, "url">): Promise<string>;
}

/** A concrete, explicitly public page URL and its known content modification time. */
interface SitemapEntry {
    pathname: string;
    lastmod?: Date | string;
    index?: boolean;
}
/** Inputs for the pure XML sitemap renderer. */
interface SitemapOptions {
    /** Site origin, for example `https://example.test`. */
    origin: string;
    /** Registered routes returned by `app.listRoutes("page")`. */
    routes: readonly RouteEntry[];
    /** Explicit allowlist of concrete public pathnames. */
    entries: readonly SitemapEntry[];
    /** Known content or deployment modification time used when an entry omits one. */
    lastmod?: Date | string;
}
/** Render deterministic XML for explicitly listed concrete, registered page paths. */
declare function renderSitemap(options: SitemapOptions): string;

export { Guard, Page, RouteEntry, ServerOptions, ServerRenderer, ServerRequest, ServerYvee, ServerYveeOptions, renderSitemap };
export type { SitemapEntry, SitemapOptions };
