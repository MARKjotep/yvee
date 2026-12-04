/// <reference path="./assets.d.ts" />
import { Y as YveeAppCore, I as IStateful, a as YveeURL, D as DisposalScope, B as BrowserYveeOptions, G as Guard, P as Page, M as MountOptions } from './chunks/core.d-Beb9bK0W.js';
export { C as Constructor, b as ContextGuard, c as DOM, d as DOMAttr, e as DOMComponent, f as DOMContext, g as Derived, F as FailurePage, h as GuardApp, i as GuardContext, j as GuardContextInput, k as GuardFactory, l as GuardFallback, m as GuardPredicate, n as GuardRedirect, o as GuardRejection, p as GuardResult, H as HeadConfig, q as HeadResult, K as KeyedList, r as KeyedListKey, s as KeyedListOptions, t as KeyedListSource, u as KeyedRow, L as Layout, v as MissingPage, w as PageFetchContext, R as Ref, x as RegionCache, y as RegionChromeContext, z as RegionChromeLoader, A as RegionChromeModule, E as RegionEnterContext, J as RegionGuard, N as RegionGuardContext, O as RegionLeaveContext, Q as RegionLevel, S as RegionLevelMetadata, T as RegionLevelOptions, U as RegionLoader, V as RegionModule, W as RouteBook, X as RouteEntry, Z as Seo, _ as SeoProps, $ as SiteAnalyticsCallback, a0 as SiteAnalyticsEvent, a1 as State, a2 as StateHook, a3 as Transport, a4 as allGuards, a5 as buildReturnTo, a6 as createGuard, a7 as defaultViewFor, a8 as dom, a9 as error, aa as frag, ab as interpolate, ac as keyed, ad as normalizePath, ae as page, af as paramsGuard, ag as readReturnTo, ah as regionLevel, ai as regionLevelIds, aj as regionTree, ak as requireGuard, al as route, am as toURL, an as use, ao as whenGuard } from './chunks/core.d-Beb9bK0W.js';

/** Browser-focused app facade. The consuming application loads its own entry script. */
declare class BrowserYvee<TData extends Record<string, unknown> = Record<string, unknown>> extends YveeAppCore<TData, BrowserYvee<TData>> {
    readonly url: IStateful<YveeURL>;
    readonly loading: IStateful<boolean>;
    readonly history: {
        navigate: (path: string | YveeURL, state?: Record<string, unknown>) => void;
        replace: (path: string | YveeURL, state?: Record<string, unknown>) => void;
        back: () => void;
        forward: () => void;
    };
    resources: DisposalScope;
    onError?: (error: unknown, url: YveeURL) => void;
    private readonly root;
    private readonly browser;
    constructor(options?: BrowserYveeOptions);
    use(...guards: Guard<BrowserYvee<TData>, Page<TData>, TData>[]): this;
    mount(options?: MountOptions<TData>): Promise<() => void>;
    dispose(): void;
}

export { BrowserYvee, BrowserYveeOptions, DisposalScope, Guard, IStateful, MountOptions, Page, YveeURL };
