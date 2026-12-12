/// <reference path="./assets.d.ts" />
import { Y as YveeAppCore, cf as ServerYveeOptions, G as Guard, P as Page, _ as RouteEntry } from './chunks/core.d-DdKsaJ27.js';
export { C as Constructor, b as ContextGuard, c as DOM, d as DOMAttr, e as DOMComponent, f as DOMContext, g as Derived, D as DisposalScope, F as FailurePage, h as GuardApp, i as GuardContext, j as GuardContextInput, k as GuardFactory, l as GuardFallback, m as GuardPredicate, n as GuardRedirect, o as GuardRejection, p as GuardResult, H as HeadConfig, q as HeadResult, I as IStateful, K as KeyedList, r as KeyedListKey, s as KeyedListOptions, t as KeyedListSource, u as KeyedRow, L as Layout, v as LayoutContext, w as MissingPage, x as PageFetchContext, y as PageLeaveContext, R as Ref, z as RegionCache, A as RegionChromeContext, E as RegionChromeLoader, J as RegionChromeModule, N as RegionEnterContext, O as RegionGuard, Q as RegionGuardContext, S as RegionLeaveContext, T as RegionLevel, U as RegionLevelMetadata, V as RegionLevelOptions, W as RegionLoader, X as RegionModule, Z as RouteBook, $ as Seo, a0 as SeoProps, a1 as SiteAnalyticsCallback, a2 as SiteAnalyticsEvent, a3 as State, a4 as StateHook, a5 as Transport, a as YveeURL, a6 as allGuards, a7 as buildReturnTo, a8 as createGuard, a9 as defaultViewFor, aa as dom, ab as error, ac as frag, ad as interpolate, ae as keyed, af as normalizePath, ag as page, ah as paramsGuard, ai as readReturnTo, aj as regionLevel, ak as regionLevelIds, al as regionTree, am as requireGuard, an as route, ao as toURL, ap as use, aq as whenGuard } from './chunks/core.d-DdKsaJ27.js';
import { b as ServerOptions, S as ServerRenderer, a as ServerRequest } from './chunks/server.d-DdPIh8TH.js';
export { c as ServerDataContext, d as ServerOutputLimitError, e as ServerStatusResult } from './chunks/server.d-DdPIh8TH.js';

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
