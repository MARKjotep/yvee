/// <reference path="./assets.d.ts" />
import { Y as YveeAppCore, I as IStateful, a as YveeURL, D as DisposalScope, B as BrowserYveeOptions, G as Guard, P as Page, M as MountOptions } from './chunks/core.d-DdKsaJ27.js';
export { C as Constructor, b as ContextGuard, c as DOM, d as DOMAttr, e as DOMComponent, f as DOMContext, g as Derived, F as FailurePage, h as GuardApp, i as GuardContext, j as GuardContextInput, k as GuardFactory, l as GuardFallback, m as GuardPredicate, n as GuardRedirect, o as GuardRejection, p as GuardResult, H as HeadConfig, q as HeadResult, K as KeyedList, r as KeyedListKey, s as KeyedListOptions, t as KeyedListSource, u as KeyedRow, L as Layout, v as LayoutContext, w as MissingPage, x as PageFetchContext, y as PageLeaveContext, R as Ref, z as RegionCache, A as RegionChromeContext, E as RegionChromeLoader, J as RegionChromeModule, N as RegionEnterContext, O as RegionGuard, Q as RegionGuardContext, S as RegionLeaveContext, T as RegionLevel, U as RegionLevelMetadata, V as RegionLevelOptions, W as RegionLoader, X as RegionModule, Z as RouteBook, _ as RouteEntry, $ as Seo, a0 as SeoProps, a1 as SiteAnalyticsCallback, a2 as SiteAnalyticsEvent, a3 as State, a4 as StateHook, a5 as Transport, a6 as allGuards, a7 as buildReturnTo, a8 as createGuard, a9 as defaultViewFor, aa as dom, ab as error, ac as frag, ad as interpolate, ae as keyed, af as normalizePath, ag as page, ah as paramsGuard, ai as readReturnTo, aj as regionLevel, ak as regionLevelIds, al as regionTree, am as requireGuard, an as route, ao as toURL, ap as use, aq as whenGuard } from './chunks/core.d-DdKsaJ27.js';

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
