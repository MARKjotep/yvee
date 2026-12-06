// Explicit shared platform facade. Keep these exports tied to their defining
// modules so browser/server entry graphs never pass through the root barrel.
export { Page, MissingPage, FailurePage } from "../pages/page";
export type {
  PageFetchContext, PageLeaveContext, RegionLoader, RegionModule, RegionCache,
  RegionLeaveContext, RegionEnterContext,
} from "../pages/page";
export { page, route, error, RouteBook, interpolate } from "../routing/routes";
export type { Constructor, RouteEntry, Transport } from "../routing/routes";
export { toURL, normalizePath } from "../routing/path";
export type { YveeURL } from "../routing/path";
export { regionTree, regionLevel, regionLevelIds, defaultViewFor } from "../routing/region-tree";
export type {
  RegionChromeContext, RegionChromeModule, RegionChromeLoader,
  RegionLevel, RegionLevelMetadata, RegionLevelOptions,
} from "../routing/region-tree";
export { createGuard, use, buildReturnTo, readReturnTo, requireGuard, allGuards, whenGuard, paramsGuard } from "../guards";
export type {
  Guard, GuardApp, GuardContext, GuardContextInput, GuardRedirect,
  GuardResult, GuardFactory, RegionGuard, RegionGuardContext,
  ContextGuard, GuardPredicate, GuardFallback, GuardRejection,
} from "../guards";
export { State, StateHook } from "@/core/state/stateful.core";
export type { IStateful } from "@/core/state/stateful.core";
export { Derived } from "@/core/state/derived.core";
export { Ref } from "@/core/ref.core";
export { DisposalScope } from "@/core/disposal.core";
export { DOM, dom, frag } from "@/dom/dom.dom";
export type { DOMAttr, DOMContext, DOMComponent } from "@/dom/render/contracts.dom";
export { keyed } from "@/dom/render/keyed.dom";
export type { KeyedList, KeyedListKey, KeyedListOptions, KeyedListSource, KeyedRow } from "@/dom/render/keyed.dom";
export type { HeadConfig, HeadResult } from "../rendering/head";
export type { Layout, LayoutContext } from "./types";
/** @experimental Page-view callback event and receiver types. */
export type { SiteAnalyticsEvent, SiteAnalyticsCallback } from "../analytics";
