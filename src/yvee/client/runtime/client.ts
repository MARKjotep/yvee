import { StateHook } from "@/core/core.core";
import { assignStateForRouteCommit } from "@/core/state/stateful.core";
import { DisposalScope } from "@/core/disposal.core";
import { Wizard } from "@/dom/render/oz.dom";
import { combineHead, type HeadConfig } from "../../rendering/head";
import type { PageLoad } from "../load-page";
import type { Page, RegionModule } from "../../pages/page";
import { mountRoot } from "../mount";
import { NavigationEvents } from "../navigation";
import { fromURLParts, toURL, urlKey, type YveeURL } from "../../routing/path";
import type { GuardRedirect } from "../../guards";
import { checkRegionGuards } from "../../guards";
import {
  canonicalRegionURL,
  captureRegionScroll,
  hasRegions,
  levelRegionMemory,
  recallRegion,
  regionCache,
  regionHead,
  regionModule,
  rememberRegion,
  resolveRegionId,
  restoreRegionScroll,
  sameRegionSearch,
  withRegionPreparation,
  waitForRegionPreparation,
  type RememberedRegion,
} from "../regions";
import { RouteHistory, type HistoryTraversal } from "./history";
import { StylesheetLoadError } from "../../rendering/head/stylesheets";
import { RouteScroll } from "./scroll";
import { RouteAccessibility } from "./accessibility";
import { RouteView } from "./view";
import { publishRouteFinalized } from "./route-commit";
import type { CommittedRouteReceipt } from "../../analytics";
import { createManagedRouteBodyOwner, registerManagedMountRoot } from "@/dom/render/ctx.dom";
import type { ManagedRouteBodyOwner, RendererBindingGeneration } from "@/dom/render/route-ownership.dom";
import type { RuntimeOptions, RuntimeMountOptions, ScrollPosition } from "./types";

const committedRegionIds = new WeakMap<Page, string>();

/**
 * A navigation requested while the initial page was still loading. Only the
 * latest request survives the boot window, and a request for the URL being
 * hydrated is discarded because the boot commit already delivers it.
 */
type BootNavigation =
  | {
      kind: "navigate";
      target: string;
      state?: Record<string, unknown>;
      replace: boolean;
    }
  | { kind: "pop"; url: YveeURL; state: unknown };

type RegionIntent =
  | { kind: "app"; state: Record<string, unknown> | undefined; replace: boolean }
  | { kind: "pop"; previous: YveeURL; scroll: ScrollPosition | undefined; traversal: HistoryTraversal };

type RegionSwapResult = "applied" | "failed" | "stale" | { stylesheetFailure: StylesheetLoadError };

interface AppRequest {
  controller: AbortController;
  state?: Record<string, unknown>;
  replace: boolean;
  direct: boolean;
  redirects: number;
  startedAt: number;
  target?: YveeURL;
  address?: string;
  entry?: unknown;
}

export class YveeClient {
  private readonly navigation: NavigationEvents;
  private readonly history: RouteHistory;
  private readonly scroll: RouteScroll;
  private readonly accessibility: RouteAccessibility;
  private readonly view: RouteView;
  private nonce: string | undefined;
  private hostLanguage: string | undefined;
  private element: HTMLElement | undefined;
  private mounted = false;
  /** True from mount start until the initial page is committed and the URL hook is attached. */
  private booting = false;
  /** Latest navigation requested during the boot window, applied when boot settles. */
  private bootQueue: BootNavigation | undefined;
  private ignoreURLHook = false;
  // The state watcher can run after earlier asynchronous subscribers.
  private mirroredURL: YveeURL | undefined;
  private activeTraversal: HistoryTraversal | undefined;
  private revision = 0;
  private mountEpoch = 0;
  private mountController: AbortController | undefined;
  private layoutResources: DisposalScope | undefined;
  private redirects = 0;
  private readonly routeOwner: { currentURL: YveeURL | undefined; activePage: Page | undefined; stopPage: (() => void) | undefined } = { currentURL: undefined, activePage: undefined, stopPage: undefined };
  private get stopPage() { return this.routeOwner.stopPage; }
  private set stopPage(value: (() => void) | undefined) { this.routeOwner.stopPage = value; }
  private readonly pendingPages = new Set<() => void>();
  private get currentURL() { return this.routeOwner.currentURL; }
  private set currentURL(value: YveeURL | undefined) { this.routeOwner.currentURL = value; }
  private get activePage() { return this.routeOwner.activePage; }
  private set activePage(value: Page | undefined) { this.routeOwner.activePage = value; }
  private regionEpoch = 0;
  private pendingNavigation:
    | { key: string; replace: boolean; scroll?: ScrollPosition }
    | undefined;
  private stopURL: (() => void) | undefined;
  private activeLoad: AbortController | undefined;
  private appRequest: AppRequest | undefined;
  private cancelingAppRequest = false;
  private readonly cancellationIntents: Array<{ kind: "app" | "pop"; run(): void }> = [];
  /** Abort controller for the in-flight region guard run, if any. */
  private regionGuardRun: AbortController | undefined;
  private readonly pendingRegionScopes = new Set<DisposalScope>();
  private analyticsSink: ((receipt: CommittedRouteReceipt) => void) | undefined;
  private redirectReceipt: { source: "navigation" | "history"; startedAt: number } | undefined;
  private releaseManagedRoot: (() => void) | undefined;
  private bodyOwner: ManagedRouteBodyOwner | undefined;
  private initialGeneration: RendererBindingGeneration | undefined;

  constructor(private readonly options: RuntimeOptions) {
    this.history = new RouteHistory({ id: options.id, enabled: options.useHistory, currentURL: () => this.currentURL });
    this.scroll = new RouteScroll({ history: this.history, isCurrent: revision => this.mounted && revision === this.revision });
    this.accessibility = new RouteAccessibility(options.id, () => this.element);
    this.view = new RouteView({
      id: options.id,
      root: options.root,
      isCurrent: revision => this.mounted && revision === this.revision,
      onAfterCommitError: error => {
        const url = this.currentURL ?? this.initialURL();
        try { this.options.onError?.(error, url); } catch { /* post-commit errors cannot undo the published pair */ }
      },
    });
    this.navigation = new NavigationEvents({
      base: options.base,
      history: options.useHistory,
      root: () => this.element,
      onPop: (url, state) => this.handlePop(url, state),
      navigate: (path) => this.navigate(path),
    });
  }

  async mount(options: RuntimeMountOptions = {}) {
    this.unmount();
    const mountRevision = this.revision;
    const layoutResources = new DisposalScope();
    this.layoutResources = layoutResources;
    try {
      return await this.mountAtRevision(options, mountRevision, layoutResources);
    } catch (error) {
      if (mountRevision === this.revision) {
        let failure = error;
        try { this.unmount(); } catch (cleanup) { failure = new AggregateError([error, cleanup], "Mount cleanup failed."); }
        try { this.options.onError?.(failure, this.initialURL()); } catch { /* preserve the mount failure */ }
        throw failure;
      }
      throw error;
    }
  }

  private async mountAtRevision(options: RuntimeMountOptions, mountRevision: number, layoutResources: DisposalScope) {
    const startedAt = monotonicNow();
    this.analyticsSink = this.options.createAnalyticsSink?.();
    this.options.onMount?.();
    const mountController = new AbortController();
    this.mountController = mountController;
    this.nonce = options.nonce;
    this.hostLanguage = document.documentElement?.getAttribute?.("lang") ?? undefined;
    this.view.nonce = options.nonce;
    const mountEpoch = this.mountEpoch;
    const stop = () => { if (mountEpoch === this.mountEpoch) this.unmount(); };
    this.element = options.id
      ? document.getElementById(options.id) ?? undefined
      : document.body;
    if (!this.element) throw new Error(`Yvee mount element not found: ${options.id}`);

    if (!document.body.id) document.body.id = options.id ?? this.options.id;
    this.element.dataset.app = this.options.id;
    this.releaseManagedRoot = registerManagedMountRoot(this.element);
    this.view.setMountRoot(this.element);
    this.bodyOwner = createManagedRouteBodyOwner(this.element);
    this.view.setBodyOwner(this.bodyOwner);
    this.mounted = true;
    // Intercept links and popstate from the very start of hydration. Waiting
    // until the initial page is committed leaves a window (seconds on slow
    // devices) where a click becomes a native full-page reload.
    this.booting = true;
    this.bootQueue = undefined;
    this.navigation.start();

    this.options.onLoading(true);
    const firstPage = await this.resolveInitialPage(this.initialURL());
    if (!this.mounted || mountRevision !== this.revision) { if (firstPage.kind === "ready") firstPage.dispose?.(); return stop; }

    if (firstPage.kind === "ready") {
      if (firstPage.dispose) this.pendingPages.add(firstPage.dispose);
      if (firstPage.failure !== undefined) {
        this.options.onError?.(firstPage.failure, firstPage.url);
      }
      const canonical = firstPage.page
        ? canonicalRegionURL(firstPage.page, firstPage.url)
        : undefined;
      if (canonical) {
        firstPage.url = canonical;
        firstPage.page!.url = canonical;
        this.history.write(canonical, undefined, true);
      }
      this.options.url.value = firstPage.url;
      this.options.root.value = firstPage.body;
      const baseHead = combineHead(
        this.options.getHead(),
        firstPage.baseHead ?? firstPage.head,
      );
      // `firstPage.head` already contains the page and initial region layers.
      // Combine it with app defaults once so route SEO keeps its own precedence
      // when the browser resolves the initial head during hydration.
      const initialHead = this.view.stage(
        combineHead(this.options.getHead(), firstPage.head),
        mountRevision,
        this.effectiveDocumentLanguage(firstPage.page),
      );
      this.view.base = baseHead;
      this.view.regionHead = firstPage.regionHead;
      this.view.active = initialHead;
      await initialHead.ready;
      if (!this.mounted || mountRevision !== this.revision) {
        initialHead();
        return stop;
      }
      const layout = this.options.getLayout();
      const initialGeneration = await mountRoot({
        element: this.element,
        id: this.options.id,
        root: this.options.root,
        layoutContext: { resources: layoutResources },
        isCurrent: () => this.mounted && mountRevision === this.revision,
        signal: mountController.signal,
        ...(this.nonce === undefined ? {} : { nonce: this.nonce }),
        ...(options.className ? { className: options.className } : {}),
        ...(options.hydrate === undefined ? {} : { hydrate: options.hydrate }),
        ...(layout ? { layout } : {}),
        stagedHead: initialHead,
        owner: this.bodyOwner,
      });
      this.view.releasePending(initialHead);
      if (!this.mounted || mountRevision !== this.revision) return stop;
      this.initialGeneration = initialGeneration;
      this.accessibility.mount();
      this.stopPage = firstPage.dispose;
      this.activePage = firstPage.page;
      if (firstPage.page) {
        committedRegionIds.set(firstPage.page, firstPage.page.region.value);
        rememberRegion(firstPage.page, firstPage.url, firstPage.page.region.value);
      }
      if (firstPage.dispose) this.pendingPages.delete(firstPage.dispose);
      this.view.remember(firstPage.body, combineHead(this.options.getHead(), firstPage.head));
      this.currentURL = firstPage.url;
      this.history.initialize(firstPage.url);
      this.publishReceipt(firstPage.url, firstPage.route, "mount", startedAt);
      this.initialGeneration?.adopt?.();
      this.initialGeneration?.resume();
      try { initialHead.finalize(); } catch (error) { try { this.options.onError?.(error, firstPage.url); } catch { /* continue post-commit work */ } }
      this.notifyFinalization(firstPage.url, firstPage.page, firstPage.status, true);
    }

    this.options.onLoading(false);
    await this.watchURL();
    if (!this.mounted || mountRevision !== this.revision) return stop;
    // The boot commit owns the URL and history entry now; replay the latest
    // request made while it was pending through the normal navigation paths.
    this.settleBoot();
    return stop;
  }

  navigate(path: string | YveeURL, state?: Record<string, unknown>, replace = false) {
    if (this.cancelingAppRequest) { this.cancellationIntents.push({ kind: "app", run: () => this.navigate(path, state, replace) }); return; }
    if (this.view.deferIntent(() => this.navigate(path, state, replace))) return;
    if (this.history.deferDuringRestoration(() => this.navigate(path, state, replace))) return;
    const raw = typeof path === "string"
      ? toURL(path)
      : fromURLParts(path.path, path.search, path.hash);

    // While the initial page is loading the runtime owns the URL and history
    // entry; remember the raw request instead of corrupting the boot commit.
    if (this.booting) {
      this.queueBootNavigation(raw, state, replace);
      return;
    }

    if (this.cancelAppRequest()) return;

    const target = this.rememberedTarget(raw);

    if (this.currentURL && urlKey(target) === urlKey(this.currentURL)) {
      if (this.redirectReceipt) this.restoreRedirectToDisplayedRoute(replace);
      this.redirectReceipt = undefined;
      return;
    }
    this.view.invalidate();
    if (!this.mounted) {
      this.options.url.value = target;
      return;
    }
    if (this.isHashNavigation(target)) {
      this.redirectReceipt = undefined;
      this.navigateHash(target, state, replace);
      return;
    }
    const region = this.regionNavigation(target);
    if (region === "apply") {
      this.redirectReceipt = undefined;
      void this.navigateRegion(target, { kind: "app", state, replace });
      return;
    }
    // A region URL that resolves to the displayed region needs no work.
    if (region === "noop") { this.redirectReceipt = undefined; return; }

    const request: AppRequest = { controller: new AbortController(), ...(state === undefined ? {} : { state }), replace, direct: false, redirects: 0, startedAt: monotonicNow(), ...(typeof location === "undefined" ? {} : { address: location.href, entry: history.state }) };
    this.appRequest = request;
    void this.requestAppRoute(target, request);
  }

  private cancelAppRequest(traversal = false) {
    const request = this.appRequest;
    if (!request) return false;
    this.appRequest = undefined;
    this.cancelingAppRequest = true;
    let queued = false;
    try {
      this.revision++;
      this.activeLoad?.abort();
      this.activeLoad = undefined;
      this.view.invalidate();
      try { this.view.discardPending(); } catch { /* superseded cleanup must not publish an error */ }
      try { this.discardPendingPages(); } catch { /* continue canceling the stale request */ }
      request.controller.abort();
      this.options.onLoading(false);
    } finally {
      this.cancelingAppRequest = false;
      const intents = this.cancellationIntents.splice(0);
      const pop = [...intents].reverse().find(intent => intent.kind === "pop");
      const next = pop ?? (traversal ? undefined : intents[intents.length - 1]);
      if (next) queueMicrotask(next.run);
      queued = next !== undefined;
    }
    return queued;
  }

  private async requestAppRoute(target: YveeURL, request: AppRequest) {
    const current = () => this.mounted && this.appRequest === request && !request.controller.signal.aborted;
    if (!current()) return;
    request.target = target;
    const from = this.currentURL;
    const page = this.activePage;
    if (!from || urlKey(target) === urlKey(from)) { this.appRequest = undefined; return; }
    try {
      const result = await page?.pageWillLeave?.({
        from: fromURLParts(from.path, from.search, from.hash),
        to: fromURLParts(target.path, target.search, target.hash),
        params: { ...page.params }, data: page.data, signal: request.controller.signal,
      });
      if (!current()) return;
      if (result?.kind === "stop") { this.appRequest = undefined; return; }
      if (result?.kind === "redirect") {
        const redirect = result.returnTo === undefined || result.returnTo === false ? result.to : appendReturnTo(result.to, result.returnTo === true ? urlKey(target) : result.returnTo);
        this.redirectAppRequest(redirect, result.replace ?? true, request);
        return;
      }
      const proceed = () => {
        if (!current()) return;
        // A pending history move can commit while this departure guard waits.
        // Recheck that the permission still belongs to the displayed view.
        if (this.activePage !== page || this.currentURL !== from) return this.requestAppRoute(target, request);
        return this.transition(target, false, undefined, request);
      };
      if (!this.history.deferDuringRestoration(() => { void proceed(); })) await proceed();
    } catch (error) {
      if (!current()) return;
      this.appRequest = undefined;
      this.options.onError?.(error, target);
    }
  }

  private redirectAppRequest(path: string, replace: boolean, request: AppRequest) {
    const target = this.rememberedTarget(toURL(path));
    if (this.currentURL && urlKey(target) === urlKey(this.currentURL)) { this.appRequest = undefined; return; }
    if (++request.redirects > 10) {
      this.appRequest = undefined;
      this.options.onError?.(new Error("Yvee redirect limit exceeded."), request.target ?? target);
      return;
    }
    request.replace = replace;
    if (this.isHashNavigation(target) || this.regionNavigation(target)) {
      this.appRequest = undefined;
      this.navigate(target, undefined, replace);
      return;
    }
    void this.requestAppRoute(target, request);
  }

  /**
   * Remember the latest in-app request made while the boot commit is pending.
   * A request for the URL being hydrated is dropped, and a newer request always
   * replaces an older one so the user's last intent wins.
   */
  private queueBootNavigation(
    target: YveeURL,
    state: Record<string, unknown> | undefined,
    replace: boolean,
  ) {
    const bootURL = this.currentURL ?? this.initialURL();
    if (urlKey(target) === urlKey(bootURL)) {
      // Clicking the URL already displayed needs no navigation. A queued pop
      // still wins: the address bar, not the link, moved.
      if (this.bootQueue?.kind !== "pop") this.bootQueue = undefined;
      return;
    }
    const queued: BootNavigation = {
      kind: "navigate",
      target: urlKey(target),
      replace,
    };
    if (state !== undefined) queued.state = state;
    this.bootQueue = queued;
  }

  /**
   * Leave the boot window and apply at most the latest request made during it.
   * The boot commit has already set the displayed URL, so the normal navigation
   * paths decide whether any work remains.
   */
  private settleBoot() {
    this.booting = false;
    const queued = this.bootQueue;
    this.bootQueue = undefined;
    if (!queued || !this.mounted) return;
    if (queued.kind === "pop") {
      this.handlePop(queued.url, queued.state);
      return;
    }
    this.navigate(queued.target, queued.state, queued.replace);
  }

  /**
   * A history move during the boot window is queued so it cannot abort or
   * desync the boot transition; it is replayed through this same path once the
   * initial page has committed.
   */
  private handlePop(url: YveeURL, state: unknown) {
    if (this.cancelingAppRequest) { this.cancellationIntents.push({ kind: "pop", run: () => this.handlePop(url, state) }); return; }
    if (this.view.deferIntent(() => this.handlePop(url, state))) return;
    if (this.booting) {
      this.bootQueue = { kind: "pop", url, state };
      return;
    }
    if (this.history.consumeRestoration(state)) return;
    if (this.cancelAppRequest(true)) return;
    this.activeTraversal = undefined;
    // Classify before clearing pending state: an in-flight transition owns
    // the URL and must still complete as a full navigation. A fragment-only
    // move wins over the region path because the search did not change.
    const hashOnly = this.isHashOnlyPop(url);
    const regionOnly = !hashOnly && this.isRegionOnlyPop(url);
    if (this.currentURL && urlKey(url) === urlKey(this.currentURL)) {
      // Back can return to the page that is still displayed while a newer
      // route is waiting on a guard or staged head. That history move wins:
      // abort the pending route and restore the reactive URL before returning.
      const requestedURL = this.options.url.value;
      const routeTransitionPending = urlKey(requestedURL) !== urlKey(this.currentURL);
      if (this.activeLoad || this.pendingNavigation || this.regionGuardRun || this.pendingRegionScopes.size || routeTransitionPending) {
        this.revision++;
        this.regionEpoch++;
        this.activeLoad?.abort();
        this.activeLoad = undefined;
        this.abortRegionGuards();
        this.abortPendingRegionScopes();
        this.pendingNavigation = undefined;
        this.redirectReceipt = undefined;
        this.view.invalidate();
        const errors: unknown[] = [];
        try { this.view.discardPending(); } catch (error) { errors.push(error); }
        try { this.discardPendingPages(); } catch (error) { errors.push(error); }
        this.options.onLoading(false);
        if (errors.length) {
          try { this.options.onError?.(new AggregateError(errors, "History rollback cleanup failed."), url); }
          catch { /* history rollback still restores the displayed URL */ }
        }
        this.updateURL(url);
      }
      const restoredScroll = this.history.pop(url, state);
      this.history.trackDisplayedEntry();
      const revision = this.revision;
      void this.scroll.restoreScroll(restoredScroll, revision, url).catch(error => {
        if (this.mounted && revision === this.revision) this.options.onError?.(error, url);
      });
      return;
    }
    this.view.invalidate();
    const previous = this.currentURL;
    const traversal = this.history.traversal(state);
    this.activeTraversal = hashOnly ? undefined : traversal;
    const scroll = this.history.pop(url, state);
    this.pendingNavigation = undefined;
    this.updateURL(url);
    if (hashOnly) this.applyHashPop(url);
    else if (regionOnly && previous) void this.navigateRegion(url, { kind: "pop", previous, scroll, traversal });
    else void this.transition(url, true, scroll, undefined, traversal);
  }

  /**
   * A pop that only moved the fragment on the displayed route needs no page
   * load. Unlike a fragment navigation it must not push, because the history
   * entry already moved.
   */
  private isHashOnlyPop(url: YveeURL) {
    const current = this.currentURL;
    return Boolean(
      this.mounted &&
      current &&
      // An in-flight transition owns the URL state and history bookkeeping.
      !this.activeLoad &&
      !this.pendingNavigation &&
      url.path === current.path &&
      url.search === current.search &&
      url.hash !== current.hash,
    );
  }

  private applyHashPop(url: YveeURL) {
    const revision = this.revision;
    this.currentURL = url;
    this.history.trackDisplayedEntry();
    void this.scroll.scrollToRoute(url, revision).then(() => {
      if (this.mounted && revision === this.revision) {
        this.accessibility.focusFragment(url, () => this.mounted && revision === this.revision);
        this.history.trackDisplayedEntry();
      }
    }).catch(error => {
      if (this.mounted && revision === this.revision) this.options.onError?.(error, url);
    });
  }

  /**
   * Rewrite a region-less target for a different path to the region last active
   * on that path so the transition (and its server render) uses the region the
   * user last saw. Same-path targets keep their explicit query: an in-page tab
   * link that omits the region intentionally targets the default region, and
   * the region classifier swaps it without a transition. Explicit region
   * parameters win, and the initial document load never passes through here, so
   * hydration always follows the URL's region.
   *
   * A bare `regionTree` level id is one exception inside the explicit-query
   * rule: when that level remembered a composite view on the same path, the
   * target is rewritten to the composite so the sidebar tab reopens where the
   * user left. Explicit composite ids and plain region ids always win.
   */
  private rememberedTarget(target: YveeURL): YveeURL {
    if (!this.mounted || this.activeLoad || this.pendingNavigation) return target;
    const memory = recallRegion(target.path);
    if (!memory) return target;
    const samePath = Boolean(this.currentURL && target.path === this.currentURL.path);
    const requested = target.params.get(memory.regionParam);
    if (!requested) {
      // Same-page links are an explicit in-page intent; never revive memory here.
      if (samePath) return target;
      target = this.withRegionParam(target, memory.regionParam, memory.id);
    }
    return this.rememberedLevelTarget(target, memory, samePath);
  }

  /**
   * Resolve a bare level id to the composite view remembered for it. The loaded
   * page validates the level and the composite on same-path navigations; a
   * cross-path target is validated by the route loader, which falls back to the
   * default region when the destination no longer declares the id.
   */
  private rememberedLevelTarget(
    target: YveeURL,
    memory: RememberedRegion,
    samePath: boolean,
  ): YveeURL {
    const requested = target.params.get(memory.regionParam);
    if (!requested) return target;
    const page = samePath ? this.activePage : undefined;
    // A page that turned the opt-in off must not revive per-level memory, and
    // without a live region declaration there is no level to resolve.
    if (page && (!page.rememberRegion || !page.regions)) return target;
    const view = levelRegionMemory(target.path, requested, page?.regions);
    if (!view || view === requested) return target;
    return this.withRegionParam(target, memory.regionParam, view);
  }

  private withRegionParam(target: YveeURL, regionParam: string, id: string): YveeURL {
    const params = new URLSearchParams(target.params);
    params.set(regionParam, id);
    const search = params.toString();
    return { ...target, search: search ? `?${search}` : "", params };
  }

  back() {
    if (this.history.deferDuringRestoration(() => this.back())) return;
    if (typeof history !== "undefined") history.back();
  }

  forward() {
    if (this.history.deferDuringRestoration(() => this.forward())) return;
    if (typeof history !== "undefined") history.forward();
  }

  /**
   * A fragment change on the displayed page needs no page load, so it must skip
   * the URL hook while still pushing an entry and scrolling to the anchor.
   */
  private isHashNavigation(target: YveeURL) {
    const current = this.currentURL;
    return Boolean(
      current &&
      // An in-flight transition owns the URL state and history bookkeeping.
      !this.activeLoad &&
      !this.pendingNavigation &&
      target.path === current.path &&
      target.search === current.search &&
      target.hash !== current.hash,
    );
  }

  private navigateHash(target: YveeURL, state?: Record<string, unknown>, replace = false) {
    this.activeTraversal = undefined;
    const revision = this.revision;
    this.history.saveCurrentScroll();
    this.history.write(target, state, replace);
    this.currentURL = target;
    this.history.trackDisplayedEntry();
    this.updateURL(target);
    void this.scroll.scrollToRoute(target, revision).then(() => {
      if (this.mounted && revision === this.revision) {
        this.accessibility.focusFragment(target, () => this.mounted && revision === this.revision);
        this.history.trackDisplayedEntry();
      }
    }).catch(error => {
      if (this.mounted && revision === this.revision) this.options.onError?.(error, target);
    });
  }

  /**
   * Region navigation is a soft URL change: same route, same non-region query,
   * and either a different region, a different fragment, or an unknown region
   * id that must be canonicalized. Anything else falls through to a transition.
   */
  private regionNavigation(target: YveeURL): "apply" | "noop" | undefined {
    const current = this.currentURL;
    const page = this.activePage;
    if (!this.mounted || !current) return undefined;
    if (this.activeLoad || this.pendingNavigation) return undefined;
    if (!hasRegions(page)) return undefined;
    if (!this.isRegionURL(target, page)) return undefined;
    const next = resolveRegionId(page, target)?.id;
    if (!next) return undefined;
    // An unknown id resolves to the default region; apply it so the address can
    // be canonicalized instead of no-opping with a stale parameter.
    if (canonicalRegionURL(page, target)) return "apply";
    if (next !== (committedRegionIds.get(page) ?? page.region.value)) return "apply";
    return target.hash === current.hash ? "noop" : "apply";
  }

  private isRegionOnlyPop(url: YveeURL) {
    if (!this.mounted || !this.currentURL) return false;
    if (this.activeLoad || this.pendingNavigation) return false;
    const page = this.activePage;
    return Boolean(page && hasRegions(page) && this.isRegionURL(url, page));
  }

  private isRegionURL(url: YveeURL, page: Page) {
    const current = this.currentURL!;
    // The fragment may move with the region; the page load only depends on the
    // route and the non-region query.
    return url.path === current.path &&
      sameRegionSearch(url, current, page.regionParam!);
  }

  /**
   * Guard and leave preparation must be identical for app requests and traversal.
   * Only a pop has already moved the address: check its URL after each await and
   * restore the prior URL on denial. Keep publication in this same async turn.
   */
  private async navigateRegion(url: YveeURL, intent: RegionIntent) {
    const epoch = ++this.regionEpoch;
    this.abortRegionGuards();
    this.abortPendingRegionScopes();
    const page = this.activePage;
    const pop = intent.kind === "pop";
    const previous = pop ? intent.previous : this.currentURL;
    if (!page || !previous) return;
    await waitForRegionPreparation(page);
    if (!this.mounted || epoch !== this.regionEpoch || this.activePage !== page) return;
    const resolution = resolveRegionId(page, url);
    const region = resolution?.id;
    if (!resolution || region === undefined) return;
    const revision = this.revision;
    const current = () => this.mounted && revision === this.revision && this.activePage === page &&
      (!pop || (this.activeTraversal === intent.traversal && urlKey(this.options.url.value) === urlKey(url))) &&
      epoch === this.regionEpoch;
    const report = (error: unknown) => {
      if (this.mounted && revision === this.revision) this.options.onError?.(error, url);
    };
    const deny = (error?: unknown) => {
      if (!current()) return;
      if (pop) {
        this.activeTraversal = undefined;
        this.currentURL = previous;
        this.restoreURL(previous);
      }
      if (error !== undefined || !pop) this.options.onError?.(error, url);
    };
    const settlePop = (scroll: ScrollPosition | undefined) => {
      this.history.trackDisplayedEntry();
      if (url.hash) void this.scroll.scrollToRoute(url, revision).catch(report);
      else void this.scroll.restoreScroll(scroll, revision, url).catch(report);
    };

    if (page.strictRegions && resolution.unknown !== undefined) {
      deny(new Error(`Unknown Yvee region: ${resolution.unknown}`));
      return;
    }
    const displayedRegion = committedRegionIds.get(page) ?? page.region.value;
    if (region !== displayedRegion) {
      const decision = await this.regionGuardDecision(page, url, region, displayedRegion);
      if (decision === "stale" || !current()) return;
      if (decision.kind === "stop") { if (pop) deny(); return; }
      if (decision.kind === "redirect") { this.regionGuardRedirect(decision, url); return; }
      if (page.regionWillLeave) {
        try {
          await page.regionWillLeave({
            from: displayedRegion,
            to: region,
            url,
            params: page.params,
            data: page.data,
            signal: page.resources.signal,
          });
        } catch (error) {
          deny(error);
          return;
        }
        if (!current()) return;
      }
    } else if (pop) {
      this.activeTraversal = undefined;
      this.currentURL = url;
      settlePop(intent.scroll);
      return;
    } else if (!canonicalRegionURL(page, url)) {
      this.history.write(url, intent.state, intent.replace);
      this.currentURL = url;
      this.updateURL(url);
      this.history.trackDisplayedEntry();
      return;
    }

    if (!pop) {
      this.activeTraversal = undefined;
      this.history.saveCurrentScroll();
      this.history.write(url, intent.state, intent.replace);
      this.updateURL(url);
    }
    const token = { epoch, revision, urlKey: urlKey(url) };
    void this.swapRegion(page, url, region, token, pop).then(result => {
      if (pop) {
        if (!current()) return;
        if (typeof result === "object") {
          this.retainAfterTraversal(previous, intent.traversal, result.stylesheetFailure, url);
          return;
        }
        this.activeTraversal = undefined;
        if (result === "applied") { this.redirects = 0; settlePop(intent.scroll); }
        else if (result === "failed") this.restoreURL(previous);
        return;
      }
      if (result === "failed") {
        if (this.isRegionCurrent(page, token)) this.rollbackRegion(previous, intent.replace);
        return;
      }
      if (result !== "applied" || !this.isRegionCurrent(page, token)) return;
      this.redirects = 0;
      const address = this.canonicalizeRegion(page, url);
      this.history.trackDisplayedEntry();
      // A no-hash app request keeps the existing save/restore semantics.
      if (!address.hash) return;
      void this.scroll.scrollToRoute(address, revision).catch(error => {
        if (this.mounted && revision === this.revision) this.options.onError?.(error, address);
      });
    });
  }

  /**
   * Replace an entry naming an unknown region id with the resolved default so
   * the address bar never keeps a parameter the runtime ignored.
   */
  private canonicalizeRegion(page: Page, url: YveeURL): YveeURL {
    const canonical = canonicalRegionURL(page, url);
    if (!canonical) return url;
    this.history.write(canonical, undefined, true);
    this.currentURL = canonical;
    this.updateURL(canonical);
    this.history.trackDisplayedEntry();
    return canonical;
  }

  /**
   * Run the guards declared for `region`. Returns their decision, or `"stale"`
   * when a newer guard run, transition or unmount aborted this one. A guard
   * error denies the navigation and is reported; an abort stays silent because
   * a newer interaction owns the runtime state.
   */
  private async regionGuardDecision(
    page: Page,
    url: YveeURL,
    region: string,
    from: string | undefined,
  ): Promise<{ kind: "allow" } | { kind: "stop" } | GuardRedirect | "stale"> {
    const guards = page.regionGuards?.[region];
    if (!guards || guards.length === 0) return { kind: "allow" };
    this.abortRegionGuards();
    const controller = new AbortController();
    this.regionGuardRun = controller;
    try {
      return await checkRegionGuards(guards, {
        app: this.options.app,
        page,
        url,
        params: page.params,
        data: page.data,
        signal: controller.signal,
        region,
        from,
      });
    } catch (error) {
      if (controller.signal.aborted) return "stale";
      this.options.onError?.(error, url);
      return { kind: "stop" };
    }
  }

  /**
   * Follow a region guard redirect through the normal classifier, bounded like
   * route redirects. A same-page redirect re-enters the region classifier and
   * re-runs the target region's guards.
   */
  private regionGuardRedirect(redirect: GuardRedirect, url: YveeURL) {
    if (++this.redirects > 10) {
      this.options.onError?.(new Error("Yvee redirect limit exceeded."), url);
      return;
    }
    this.navigate(redirect.to, undefined, redirect.replace ?? true);
  }

  /** Abort an in-flight region guard run so its decision can no longer apply. */
  private abortRegionGuards() {
    const run = this.regionGuardRun;
    this.regionGuardRun = undefined;
    try { run?.abort(); }
    catch { /* Abort listeners must not break navigation. */ }
  }

  private abortPendingRegionScopes() {
    for (const scope of [...this.pendingRegionScopes]) {
      this.pendingRegionScopes.delete(scope);
      try { scope.dispose(); }
      catch (error) {
        try { this.options.onError?.(error, this.currentURL ?? this.initialURL()); }
        catch { /* cancellation keeps later route work moving */ }
      }
    }
  }

  /**
   * Replace the active region's view. Scroll capture happens while the old DOM
   * is live, module loading and optional data refresh happen before any state
   * mutation, so a failure leaves the displayed region untouched.
   */
  private async swapRegion(
    page: Page,
    url: YveeURL,
    region: string,
    token: { epoch: number; revision: number },
    fromHistory = false,
  ): Promise<RegionSwapResult> {
    if (region === page.region.value) return "applied";

    captureRegionScroll(page, page.region.value, this.scrollRoot());

    let module: RegionModule;
    try {
      module = await regionModule(page, region);
    } catch (error) {
      if (!this.isRegionCurrent(page, token)) return "stale";
      this.options.onError?.(error, url);
      return "failed";
    }
    if (!this.isRegionCurrent(page, token)) return "stale";

    // Refresh runs in the incoming region's scope, before the previous scope is
    // disposed, so a failed fetch can retain the displayed region intact.
    let nextScope: DisposalScope | undefined;
    let candidateData: Record<string, unknown> = page.data;
    if (page.refreshOnRegionChange && page.fetch) {
      nextScope = new DisposalScope();
      this.pendingRegionScopes.add(nextScope);
      try {
        const fetched = await page.fetch({
          url,
          params: page.params,
          data: page.data,
          signal: nextScope.signal,
          resources: nextScope,
        });
        candidateData = Object.assign(Object.create(null), page.data, fetched);
      } catch (error) {
        this.disposeScope(nextScope, url);
        if (!this.isRegionCurrent(page, token)) return "stale";
        this.options.onError?.(error, url);
        return "failed";
      }
      if (!this.isRegionCurrent(page, token)) {
        this.disposeScope(nextScope, url);
        return "stale";
      }
    }

    const previousScope = page.regionResources;
    const previousHead = this.view.regionHead;

    const scope = nextScope ?? new DisposalScope();
    this.pendingRegionScopes.add(scope);
    const cache = regionCache(page, region);
    const retained = cache.get();
    let content: unknown;
    let nextHead: HeadConfig | undefined;
    let pendingCacheWrite: { value: unknown } | undefined;
    try {
      const prepared = await withRegionPreparation(page, { region, data: candidateData, resources: scope }, () => this.isRegionCurrent(page, token), async () => {
        const head = await regionHead(page, module);
        const value = await module.default({
          page,
          cache: {
            get: () => retained,
            set: value => { pendingCacheWrite = { value }; },
          },
        });
        return { head, value };
      });
      nextHead = prepared.head;
      content = prepared.value;
    } catch (error) {
      this.disposeScope(scope, url);
      if (!this.isRegionCurrent(page, token)) return "stale";
      this.options.onError?.(error, url);
      return "failed";
    }
    if (!this.isRegionCurrent(page, token)) {
      this.disposeScope(scope, url);
      return "stale";
    }

    const hasHeadState = Boolean(this.view.base || nextHead || previousHead);
    const staged = hasHeadState
      ? this.view.stage(
          combineHead(this.view.base ?? {}, nextHead ?? {}),
          token.revision,
          this.effectiveDocumentLanguage(page),
          this.currentURL !== undefined,
        )
      : Object.assign(() => {}, {
          ready: Promise.resolve(), cancel() {}, async activate() {},
          install() {}, async bind() {}, finalize() {}, capturePrevious() {}, suspend() {}, resume() {},
        }) as import("../../rendering/head/browser").StagedHeadCleanup;
    try {
      await staged.ready;
      if (!this.isRegionCurrent(page, token)) { staged(); this.view.releasePending(staged); this.disposeScope(scope, url); return "stale"; }
      await this.view.commitRegion(
        page.regionContent,
        content,
        staged,
        token.revision,
        () => this.isRegionCurrent(page, token),
        () => {
          this.currentURL = url;
          page.data = candidateData;
          page.regionResources = scope;
          this.pendingRegionScopes.delete(scope);
          committedRegionIds.set(page, region);
          this.view.regionHead = nextHead;
          rememberRegion(page, url, region);
          if (pendingCacheWrite) cache.set(pendingCacheWrite.value);
          return assignStateForRouteCommit(page.region as never, region as never);
        },
      );
    } catch (error) {
      try { staged(); } catch (cleanup) { this.options.onError?.(cleanup, url); }
      this.view.releasePending(staged);
      this.disposeScope(scope, url);
      if (!this.isRegionCurrent(page, token)) return "stale";
      if (fromHistory && error instanceof StylesheetLoadError) return { stylesheetFailure: error };
      this.options.onError?.(error, url);
      return "failed";
    }
    try { previousScope.dispose(); } catch (error) { try { this.options.onError?.(error, url); } catch { /* keep post-commit cleanup moving */ } }
    try { this.view.retireOutgoing(); } catch (error) { try { this.options.onError?.(error, url); } catch { /* keep post-commit work moving */ } }
    if (!this.isRegionCurrent(page, token)) return "stale";
    this.restoreRegionScrollAfterFrame(page, region, token);
    this.fireRegionDidEnter(page, region, url, token);
    return "applied";
  }

  private disposeScope(scope: DisposalScope, url: YveeURL) {
    this.pendingRegionScopes.delete(scope);
    try { scope.dispose(); }
    catch (error) { this.options.onError?.(error, url); }
  }

  /**
   * Restore tracked container offsets after the region DOM paints. The check is
   * gated by the region epoch (not the route revision) because a soft swap
   * never bumps the revision.
   */
  private restoreRegionScrollAfterFrame(
    page: Page,
    region: string,
    token: { epoch: number; revision: number },
  ) {
    scheduleFrame(() => {
      if (!this.mounted || this.activePage !== page || token.epoch !== this.regionEpoch) return;
      restoreRegionScroll(page, region, this.scrollRoot());
    });
  }

  private fireRegionDidEnter(
    page: Page,
    region: string,
    url: YveeURL,
    token: { epoch: number; revision: number },
  ) {
    const hook = page.regionDidEnter;
    if (!hook) return;
    void Promise.resolve()
      .then(() => page.regionDidEnter!({ region }))
      .catch(error => {
        if (this.isRegionCurrent(page, token)) this.options.onError?.(error, url);
      });
  }

  private scrollRoot(): ParentNode | undefined {
    if (this.element) return this.element;
    return typeof document === "undefined" ? undefined : document;
  }

  private isRegionCurrent(page: Page, token: { epoch: number; revision: number; urlKey?: string }) {
    return this.mounted &&
      this.activePage === page &&
      token.epoch === this.regionEpoch &&
      token.revision === this.revision &&
      (token.urlKey === undefined || token.urlKey === urlKey(this.options.url.value));
  }

  private rollbackRegion(previous: YveeURL, replace: boolean) {
    this.currentURL = previous;
    if (!replace && this.options.useHistory && location.protocol !== "file:") {
      this.updateURL(previous);
      history.back();
      return;
    }
    this.restoreURL(previous);
  }

  private async resolveInitialPage(url: YveeURL): Promise<PageLoad> {
    const originalURL = url;
    const controller = new AbortController();
    this.activeLoad = controller;
    // Read the SSR hint before clearing it so a stop or failed load can put the
    // original marker back exactly as the server delivered it.
    const body = document.body;
    const marker = body.dataset.error;
    delete body.dataset.error;
    try {
      const initialStatus = Number(marker);
      let result = await this.options.load(url, controller.signal,
        initialStatus >= 400 && initialStatus <= 599 ? initialStatus : undefined);
      let redirectCount = 0;

      while (result.kind === "redirect") {
        if (++redirectCount > 10) throw new Error("Yvee redirect limit exceeded.");
        url = toURL(result.to);
        result = await this.options.load(url, controller.signal);
      }

      if (urlKey(url) !== urlKey(originalURL)) this.history.write(url, undefined, true);
      if (result.kind === "ready") reconcileBodyError(result.status, body);
      else if (marker !== undefined) body.dataset.error = marker;
      return result;
    } catch (error) {
      if (marker !== undefined) body.dataset.error = marker;
      throw error;
    } finally {
      if (this.activeLoad === controller) this.activeLoad = undefined;
    }
  }

  private async transition(url: YveeURL, fromHistory = false, restoredScroll?: ScrollPosition, request?: AppRequest, traversal?: HistoryTraversal) {
    if (!request && urlKey(url) !== urlKey(this.options.url.value)) return;
    const revision = this.revision + 1;
    const receipt = this.redirectReceipt ?? { source: fromHistory ? "history" as const : "navigation" as const, startedAt: monotonicNow() };
    this.redirectReceipt = undefined;
    try {
      await this.runTransition(url, fromHistory, restoredScroll, receipt, request, traversal);
    } catch (error) {
      if (!this.mounted || revision !== this.revision || (traversal && this.activeTraversal !== traversal)) return;
      const errors = [error];
      try { this.view.discardPending(); } catch (cleanup) { errors.push(cleanup); }
      try { this.discardPendingPages(); } catch (cleanup) { errors.push(cleanup); }
      const reported = errors.length === 1 ? error : new AggregateError(errors, "Transition cleanup failed.");
      if (traversal && error instanceof StylesheetLoadError && this.currentURL) {
        this.retainAfterTraversal(this.currentURL, traversal, reported, url);
        return;
      }
      this.options.onLoading(false);
      this.options.onError?.(reported, url);
      if (request) {
        if (this.appRequest === request) this.appRequest = undefined;
        if (this.options.useHistory && location.protocol !== "file:" && request.address !== undefined && (location.href !== request.address || history.state !== request.entry)) {
          this.handlePop(toURL(location.href), history.state);
        }
      }
      else if (this.currentURL) this.cancelNavigation(url, fromHistory);
    }
  }

  private async runTransition(
    url: YveeURL,
    fromHistory = false,
    restoredScroll?: ScrollPosition,
    receipt: { source: "navigation" | "history"; startedAt: number } = { source: fromHistory ? "history" : "navigation", startedAt: monotonicNow() },
    request?: AppRequest,
    traversal?: HistoryTraversal,
  ) {
    if (request) this.activeTraversal = undefined;
    const ownsTraversal = () => !traversal || this.activeTraversal === traversal;
    this.view.invalidate();
    const revision = ++this.revision;
    this.regionEpoch++;
    this.abortRegionGuards();
    this.abortPendingRegionScopes();
    if (!request) this.history.beginTransition();
    this.view.discardPending();
    this.discardPendingPages();
    this.activeLoad?.abort();
    const controller = new AbortController();
    this.activeLoad = controller;
    this.options.onLoading(true);

    let result: PageLoad;
    try {
      result = await this.options.load(url, controller.signal);
    } catch (error) {
      if (this.activeLoad !== controller || !this.mounted) return;
      this.activeLoad = undefined;
      if (!ownsTraversal()) return;
      this.options.onLoading(false);
      this.options.onError?.(error, url);
      if (request) { if (this.appRequest === request) this.appRequest = undefined; }
      else if (this.currentURL) this.cancelNavigation(url, fromHistory);
      return;
    }

    if (!this.mounted || revision !== this.revision || controller.signal.aborted || !ownsTraversal()) {
      if (this.activeLoad === controller) this.activeLoad = undefined;
      if (result.kind === "ready") result.dispose?.();
      return;
    }
    this.activeLoad = undefined;

    if (result.kind === "stop") {
      this.options.onLoading(false);
      if (request) { if (this.appRequest === request) this.appRequest = undefined; }
      else if (this.currentURL) this.cancelNavigation(url, fromHistory);
      return;
    }
    if (result.kind === "redirect") {
      this.options.onLoading(false);
      if (request) { this.redirectAppRequest(result.to, result.replace ?? true, request); return; }
      this.redirectReceipt = receipt;
      this.followRedirect(result);
      return;
    }

    if (result.dispose) this.pendingPages.add(result.dispose);
    this.redirects = 0;
    if (result.failure !== undefined) this.options.onError?.(result.failure, result.url);
    const appHead = this.options.getHead();
    const routeHead = combineHead(appHead, result.head);
    const routeBaseHead = combineHead(appHead, result.baseHead ?? result.head);
    const page = result.page;
    const regionId = page?.region.value;
    const nextHead = this.view.stage(
      routeHead,
      revision,
      this.effectiveDocumentLanguage(result.page),
      this.currentURL !== undefined,
    );
    await nextHead.ready;
    if (!this.mounted || revision !== this.revision || controller.signal.aborted || !ownsTraversal()) {
      nextHead();
      return;
    }

    const navigationScroll = request
      ? (request.replace || result.url.hash ? undefined : this.history.getScroll(urlKey(result.url)))
      : this.pendingNavigation?.key === urlKey(url) ? this.pendingNavigation.scroll : undefined;
    const previousPage = this.stopPage;
    const publication = () => {
      this.clearPendingNavigation(url);
      this.stopPage = result.dispose;
      this.activePage = page;
      if (page && regionId !== undefined) committedRegionIds.set(page, regionId);
      if (result.dispose) this.pendingPages.delete(result.dispose);
      this.view.base = routeBaseHead;
      this.view.regionHead = result.regionHead;
      this.view.remember(result.body, routeHead);
      this.currentURL = result.url;
      this.redirectReceipt = undefined;
      return () => {
        const effects = [
          () => { if (page && regionId !== undefined) rememberRegion(page, result.url, regionId); },
          () => reconcileBodyError(result.status),
          () => this.publishReceipt(result.url, result.route, receipt.source, receipt.startedAt),
        ];
        for (const effect of effects) {
          try { effect(); } catch (error) { try { this.options.onError?.(error, result.url); } catch { /* continue independent effects */ } }
        }
      };
    };
    const isCurrent = () => this.mounted && revision === this.revision && ownsTraversal() && (request
      ? this.appRequest === request && !request.controller.signal.aborted
      : urlKey(this.options.url.value) === urlKey(url));
    const scrollEpoch = this.regionEpoch;
    const isDisplayed = () => this.mounted && revision === this.revision && scrollEpoch === this.regionEpoch &&
      (traversal !== undefined || this.appRequest === undefined) && this.currentURL !== undefined && urlKey(this.currentURL) === urlKey(result.url);
    const scroll = this.options.useHistory ? this.scroll.prepareCutover({
      url: result.url,
      position: fromHistory ? restoredScroll : navigationScroll,
      useAnchor: !fromHistory,
      rememberOutgoing: request !== undefined,
      isCurrent: isDisplayed,
      onLateAnchor: () => this.accessibility.focusFragment(result.url, isDisplayed),
    }) : undefined;
    if (request) {
      const accept = !request.direct && this.options.useHistory && location.protocol !== "file:"
        ? this.history.prepareAcceptance(result.url, request.state, request.replace, navigationScroll)
        : () => {};
      await this.view.commit(result.body, nextHead, revision, undefined, isCurrent, accept, {
        urlState: this.options.url,
        url: result.url,
        page,
        client: { target: this.routeOwner, next: { currentURL: result.url, activePage: page, stopPage: result.dispose }, pendingPages: this.pendingPages, regionIds: committedRegionIds, ...(regionId === undefined ? {} : { regionId }) },
        routeHead: { base: routeBaseHead, region: result.regionHead, combined: routeHead },
        afterCommit: () => {
          if (this.appRequest === request) this.appRequest = undefined;
          this.redirectReceipt = undefined;
          for (const effect of [
            () => { if (page && regionId !== undefined) rememberRegion(page, result.url, regionId); },
            () => reconcileBodyError(result.status),
            () => this.publishReceipt(result.url, result.route, receipt.source, request.startedAt),
          ]) { try { effect(); } catch (error) { try { this.options.onError?.(error, result.url); } catch { /* continue other postcommit effects */ } } }
        },
      }, scroll);
    } else {
      await this.view.commit(result.body, nextHead, revision, publication, isCurrent, undefined, undefined, scroll);
    }
    if (traversal && this.activeTraversal === traversal) this.activeTraversal = undefined;
    try { previousPage?.(); } catch (error) { try { this.options.onError?.(error, result.url); } catch { /* post-commit errors cannot undo the visible pair */ } }
    try { this.view.retireOutgoing(); } catch (error) { try { this.options.onError?.(error, result.url); } catch { /* keep later post-commit work running */ } }
    this.notifyFinalization(result.url, result.page, result.status, false);
    if (!this.mounted || revision !== this.revision) return;
    if (!this.options.useHistory) {
      this.accessibility.commit(result.url, () => this.mounted && revision === this.revision);
      this.options.onLoading(false);
      return;
    }
    if (!fromHistory && !request?.direct) this.history.replaceAddressIfNeeded(result.url);
    scroll?.complete();
    if (this.mounted && revision === this.revision) {
      this.accessibility.commit(result.url, () => this.mounted && revision === this.revision);
      this.options.onLoading(false);
    }
  }

  private effectiveDocumentLanguage(page: Page | undefined) {
    return page?.lang ?? this.options.getHead().lang ?? this.hostLanguage;
  }

  private publishReceipt(
    url: YveeURL,
    route: string | undefined,
    source: "mount" | "navigation" | "history",
    startedAt: number,
  ) {
    const commitMs = Math.max(0, monotonicNow() - startedAt);
    try { this.analyticsSink?.(Object.freeze({
      pathname: url.path,
      ...(route === undefined ? {} : { routePattern: route }),
      source,
      commitMs,
    })); } catch { /* Analytics cannot fail an already committed route. */ }
  }

  private notifyFinalization(url: YveeURL, page: Page | undefined, status: number | undefined, initial: boolean) {
    for (const error of publishRouteFinalized({ appId: this.options.id, url, page, status, initial })) {
      try { this.options.onError?.(error, url); } catch { /* continue notifying and retire committed owners */ }
    }
  }

  private async watchURL() {
    this.stopURL = await StateHook(url => this.handleURLRequest(url), [this.options.url], { id: `${this.options.id}_url` });
  }

  private async handleURLRequest(url: YveeURL) {
      if (this.cancelingAppRequest) {
        const target = fromURLParts(url.path, url.search, url.hash);
        this.cancellationIntents.push({ kind: "app", run: () => { void this.handleURLRequest(target); } });
        return;
      }
      if (!this.mounted || this.ignoreURLHook || this.mirroredURL === url) return;
      this.mirroredURL = undefined;
      if (this.history.deferDuringRestoration(() => { void this.handleURLRequest(url); })) return;
      if (this.currentURL && urlKey(url) === urlKey(this.currentURL)) {
        if (this.appRequest?.target && urlKey(this.appRequest.target) !== urlKey(this.currentURL)) this.cancelAppRequest();
        return;
      }
      if (this.cancelAppRequest()) return;
      this.view.invalidate();
      if (this.currentURL && this.isHashNavigation(url)) {
        this.navigateHash(url);
        return;
      }
      const region = this.regionNavigation(url);
      if (region === "apply") {
        void this.navigateRegion(url, { kind: "app", state: undefined, replace: true });
        return;
      }
      if (region === "noop") return;
      const target = fromURLParts(url.path, url.search, url.hash);
      if (this.currentURL) assignStateForRouteCommit(this.options.url as never, this.currentURL as never);
      const request: AppRequest = { controller: new AbortController(), replace: true, direct: true, redirects: 0, startedAt: monotonicNow(), address: location.href, entry: history.state };
      this.appRequest = request;
      await this.requestAppRoute(target, request);
  }

  private followRedirect(result: Extract<PageLoad, { kind: "redirect" }>) {
    const target = this.rememberedTarget(toURL(result.to));
    if (this.currentURL && urlKey(target) === urlKey(this.currentURL)) {
      this.navigate(target, undefined, result.replace ?? true);
      return;
    }
    if (++this.redirects > 10) throw new Error("Yvee redirect limit exceeded.");
    this.navigate(result.to, undefined, result.replace ?? true);
  }

  /** A redirect to the already displayed route must undo the attempted URL. */
  private restoreRedirectToDisplayedRoute(replace: boolean) {
    const current = this.currentURL;
    if (!current) return;
    this.pendingNavigation = undefined;
    // Guard redirects replace the rejected attempt's current history slot.
    // Moving back would leave the rejected URL in the forward stack and make
    // popstate change the displayed page behind the redirect's back.
    this.restoreURL(current);
    // An explicit push redirect still creates its own entry, after first
    // scrubbing the rejected attempt from the slot it occupied.
    if (!replace) {
      this.history.write(current, undefined, false, this.history.getScroll(urlKey(current)));
      this.history.trackDisplayedEntry();
    }
    // This redirect terminated at the current page; a later independent
    // redirect chain gets its own full cycle budget.
    this.redirects = 0;
  }

  private cancelNavigation(url: YveeURL, fromHistory: boolean) {
    const pending = this.pendingNavigation;
    this.pendingNavigation = undefined;

    if (
      !fromHistory &&
      pending?.key === urlKey(url) &&
      !pending.replace &&
      this.options.useHistory &&
      location.protocol !== "file:"
    ) {
      this.updateURL(this.currentURL!);
      history.back();
      return;
    }

    this.restoreURL(this.currentURL!);
  }

  private clearPendingNavigation(url: YveeURL) {
    if (this.pendingNavigation?.key === urlKey(url)) {
      this.pendingNavigation = undefined;
    }
  }

  private retainAfterTraversal(displayed: YveeURL, traversal: HistoryTraversal, error: unknown, failed: YveeURL) {
    if (this.activeTraversal !== traversal) return;
    this.activeTraversal = undefined;
    this.currentURL = displayed;
    this.history.restoreTraversal(traversal, displayed);
    this.updateURL(displayed);
    this.options.onLoading(false);
    try { this.options.onError?.(error, failed); }
    catch { /* Reporting cannot undo browser history recovery. */ }
  }

  private restoreURL(url: YveeURL) {
    this.history.restoreAddress(url);
    this.updateURL(url);
    this.history.trackDisplayedEntry();
  }

  private updateURL(url: YveeURL) {
    this.ignoreURLHook = true;
    this.mirroredURL = url;
    try {
      this.options.url.value = url;
    } finally {
      this.ignoreURLHook = false;
    }
  }

  private initialURL() {
    return toURL(location.protocol === "file:" ? "/" : location.href);
  }

  dispose() { this.unmount(); }

  private discardPendingPages() {
    const cleanups = [...this.pendingPages]; this.pendingPages.clear();
    const errors: unknown[] = [];
    for (const cleanup of cleanups) { try { cleanup(); } catch (error) { errors.push(error); } }
    if (errors.length) throw new AggregateError(errors, "Pending page cleanup failed.");
  }

  private unmount() {
    const errors: unknown[] = [];
    const cleanup = (fn: () => void) => { try { fn(); } catch (error) { errors.push(error); } };
    cleanup(() => this.cancelAppRequest());
    this.mountEpoch++;
    this.mounted = false;
    this.booting = false;
    this.bootQueue = undefined;
    this.revision++;
    const stopURL = this.stopURL; this.stopURL = undefined;
    const stopPage = this.stopPage; this.stopPage = undefined;
    const activeLoad = this.activeLoad; this.activeLoad = undefined;
    const mountController = this.mountController; this.mountController = undefined;
    const layoutResources = this.layoutResources; this.layoutResources = undefined;
    this.activePage = undefined;
    this.regionEpoch++;
    cleanup(() => activeLoad?.abort());
    cleanup(() => mountController?.abort());
    cleanup(() => this.abortRegionGuards());
    cleanup(() => this.abortPendingRegionScopes());
    cleanup(() => stopURL?.());
    cleanup(() => this.view.invalidate());
    cleanup(() => this.view.releaseActive());
    cleanup(() => this.view.discardPending());
    cleanup(() => this.navigation.stop());
    cleanup(() => this.bodyOwner?.retire());
    this.bodyOwner = undefined;
    this.initialGeneration = undefined;
    cleanup(() => { if (this.element?.id) Wizard.resetScope(this.element.id); });
    cleanup(() => this.releaseManagedRoot?.());
    this.releaseManagedRoot = undefined;
    cleanup(() => this.discardPendingPages());
    cleanup(() => stopPage?.());
    cleanup(() => layoutResources?.dispose());
    cleanup(() => this.accessibility.dispose());
    if (this.element?.dataset.app === this.options.id) delete this.element.dataset.app;
    cleanup(() => this.options.onUnmount());
    this.options.onLoading(false);
    this.currentURL = undefined;
    this.analyticsSink = undefined;
    this.redirectReceipt = undefined;
    this.view.reset();
    this.pendingNavigation = undefined;
    this.mirroredURL = undefined;
    this.activeTraversal = undefined;
    this.history.reset();
    if (errors.length) throw new AggregateError(errors, "App disposal failed.");
  }
}

function reconcileBodyError(status: number, body: HTMLElement = document.body) {
  if (status >= 400) body.dataset.error = String(status);
  else delete body.dataset.error;
}

function monotonicNow() {
  return typeof performance !== "undefined" && typeof performance.now === "function"
    ? performance.now()
    : Date.now();
}

function appendReturnTo(to: string, value: string) {
  const hashIndex = to.indexOf("#");
  const head = hashIndex < 0 ? to : to.slice(0, hashIndex);
  const hash = hashIndex < 0 ? "" : to.slice(hashIndex);
  const separator = head.includes("?") ? (head.endsWith("?") || head.endsWith("&") ? "" : "&") : "?";
  return `${head}${separator}returnTo=${encodeURIComponent(value)}${hash}`;
}

/** Run one frame callback, falling back to a macrotask outside a browser. */
function scheduleFrame(callback: FrameRequestCallback) {
  if (typeof requestAnimationFrame === "function") {
    requestAnimationFrame(callback);
    return;
  }
  setTimeout(() => callback(0), 0);
}
