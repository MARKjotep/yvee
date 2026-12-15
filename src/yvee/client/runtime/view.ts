import type { IStateful } from "@/core/core.core";
import { applyHead, type HeadCleanup, type HeadConfig } from "../../rendering/head";
import type { StagedHeadCleanup } from "../../rendering/head/browser";
import { prepareRouteTargets, setRouteBodyCommit, type RouteBodyBinding, type PreparedRouteTarget } from "@/dom/render/ctx.dom";
import { prepareStateForRouteCommit } from "@/core/state/stateful.core";
import { RendererDeliveryGate } from "@/core/state/renderer-binding.core";
import type { ManagedRouteBodyOwner, RouteBodyInstallation } from "@/dom/render/route-ownership.dom";
import type { YveeURL } from "../../routing/path";
import type { RouteScrollCutover } from "./scroll";

/** Prepared inputs for the private managed-history publication boundary. */
export interface ManagedHistoryPublication {
  readonly urlState: IStateful<YveeURL>;
  readonly url: YveeURL;
  readonly page?: unknown;
  readonly afterCommit?: () => void;
  /** Private, plain record owned by the client runtime; never application supplied. */
  readonly client?: {
    readonly target: ManagedClientRoute;
    readonly next: ManagedClientRoute;
    readonly pendingPages?: Set<() => void>;
    readonly regionIds?: WeakMap<object, string>;
    readonly regionId?: string;
  };
  readonly routeHead?: { base: HeadConfig; region: HeadConfig | undefined; combined: HeadConfig };
}

/** Client route ownership fields published in the protected route slot. */
export interface ManagedClientRoute {
  currentURL: YveeURL | undefined;
  activePage: unknown;
  stopPage: (() => void) | undefined;
}

/** Owns staged head resources and the last committed body/head for rollback. */
export class RouteView {
  active: HeadCleanup | undefined;
  nonce: string | undefined;
  /**
   * Head of the last committed route without any region contribution. Region
   * changes recombine their own head on top of this snapshot.
   */
  base: HeadConfig | undefined;
  /** Region head currently combined into the active head, if any. */
  regionHead: HeadConfig | undefined;
  private readonly pending = new Set<HeadCleanup>();
  private committedHead: HeadConfig | undefined;
  private committedBody: unknown[] | undefined;
  private headSequence = 0;
  private readonly retiredHeads = new Set<HeadCleanup>();
  private mountRoot: Element | undefined;
  private bodyOwner: ManagedRouteBodyOwner | undefined;
  private activeBody: RouteBodyInstallation | undefined;
  private committedRoute: { url: YveeURL; page: unknown } | undefined;
  get routeSnapshot() { return this.committedRoute; }
  private accepting = false;
  private readonly deferredIntents: Array<() => void> = [];
  /** Defer synchronous navigation re-entry until the accepted pair settles. */
  deferIntent(intent: () => void) {
    if (!this.accepting) return false;
    this.deferredIntents.push(intent);
    return true;
  }
  private transaction: {
    body: unknown;
    previousBody: unknown;
    state: IStateful<unknown>;
    head: StagedHeadCleanup;
    outgoing: HeadCleanup | undefined;
    revision: number;
    incoming: PreparedRouteTarget[];
    rollback: PreparedRouteTarget[];
    installed: boolean;
    cancelled: Promise<void>;
    cancel(): void;
    unwind?: () => void;
    installing?: boolean;
  } | undefined;
  constructor(private readonly options: {
    id: string;
    root: IStateful<unknown[]>;
    isCurrent(revision: number): boolean;
    onAfterCommitError?(error: unknown): void;
  }) {
    setRouteBodyCommit(options.root as object, binding => this.bindRouteBody(binding));
  }

  /** Resolve styles against the real connected host before this synchronous cutover yields. */
  private flushConnectedStyles() {
    const host = this.mountRoot ?? (typeof document !== "undefined" ? document.documentElement : undefined);
    if (host?.isConnected && typeof host.getBoundingClientRect === "function") host.getBoundingClientRect();
  }

  private async bindRouteBody(binding: RouteBodyBinding) {
    const transaction = this.transaction;
    if (transaction && binding.value === transaction.body && transaction.incoming.some(target => target.element === binding.element)) return;
    if (transaction && binding.value === transaction.previousBody && transaction.rollback.some(target => target.element === binding.element)) return;
    if (!transaction || binding.value !== transaction.body || transaction.installed) {
      binding.install();
      await binding.bind();
      return;
    }
    if (!this.options.isCurrent(transaction.revision)) throw new Error("Route commit was superseded before installation.");
    // Head applicability and body replacement run in one synchronous turn.
    transaction.installed = true;
    transaction.head.capturePrevious();
    (transaction.outgoing as StagedHeadCleanup | undefined)?.suspend();
    transaction.head.install();
    binding.install();
    this.flushConnectedStyles();
    if (!this.options.isCurrent(transaction.revision)) throw new Error("Route commit was superseded during installation.");
    await binding.bind();
    await transaction.head.bind();
  }

  remember(body: unknown[], head: HeadConfig) {
    this.committedBody = body;
    this.committedHead = head;
  }

  setMountRoot(root: Element) { this.mountRoot = root; }
  setBodyOwner(owner: ManagedRouteBodyOwner) { this.bodyOwner = owner; }

  /** Revoke and synchronously restore an installed candidate at request time. */
  invalidate() {
    if (this.deferIntent(() => this.invalidate())) return;
    const transaction = this.transaction;
    if (!transaction) return;
    if (transaction.installing) {
      transaction.cancel();
      return;
    }
    if ((transaction as typeof transaction & { committed?: boolean }).committed) {
      this.transaction = undefined;
      transaction.cancel();
      return;
    }
    try { transaction.unwind?.(); }
    finally {
      transaction.cancel();
      if (this.transaction === transaction) this.transaction = undefined;
    }
  }

  reset() {
    this.transaction?.cancel();
    this.transaction = undefined;
    this.committedHead = undefined;
    this.committedBody = undefined;
    this.committedRoute = undefined;
    this.base = undefined;
    this.regionHead = undefined;
    this.mountRoot = undefined;
    this.bodyOwner = undefined;
  }

  async setBody(body: unknown[], revision: number) {
    this.options.root.value = body;
    try {
      await this.options.root.flush();
    } catch (error) {
      if (this.options.isCurrent(revision) && this.committedBody) {
        this.options.root.value = this.committedBody;
        try { await this.options.root.flush(); }
        catch (rollback) { throw new AggregateError([error, rollback], "Route commit and rollback failed."); }
      }
      throw error;
    }
  }

  async commit(body: unknown[], head: StagedHeadCleanup, revision: number, publish?: () => void | (() => void), isCurrent = () => this.options.isCurrent(revision), accept?: () => void, historyPublication?: ManagedHistoryPublication, scroll?: RouteScrollCutover) {
    if (this.mountRoot) {
      if (accept && publish) throw new Error("History acceptance cannot use an arbitrary publication callback.");
      if (historyPublication && !accept) throw new Error("Prepared history publication requires history acceptance.");
      await this.commitManaged(this.options.root, body, head, revision, isCurrent, true, publish, accept, historyPublication, scroll);
      return;
    }
    if (accept) throw new Error("History acceptance requires a managed route body.");
    await this.commitContent(this.options.root, body, head, revision, isCurrent, true, publish, scroll);
  }

  async commitRegion(
    state: IStateful<unknown>,
    body: unknown,
    head: StagedHeadCleanup,
    revision: number,
    isCurrent: () => boolean,
    publish?: () => void | (() => void),
  ) {
    if (this.mountRoot) {
      await this.commitManaged(state, body, head, revision, isCurrent, false, publish);
      return;
    }
    const unbind = setRouteBodyCommit(state as object, binding => this.bindRouteBody(binding));
    try { await this.commitContent(state, body, head, revision, isCurrent, false, publish); }
    finally { unbind(); }
  }

  private async commitManaged(
    state: IStateful<unknown>, body: unknown, head: StagedHeadCleanup, revision: number,
    isCurrent: () => boolean, route: boolean, publish?: () => void | (() => void), accept?: () => void,
    historyPublication?: ManagedHistoryPublication, scroll?: RouteScrollCutover,
  ) {
    const controller = new AbortController();
    const gate = new RendererDeliveryGate();
    const outgoing = this.active;
    const previousBody = state.value;
    this.invalidate();
    let cancel!: () => void;
    const cancelled = new Promise<void>(resolve => { cancel = resolve; });
    const transaction = {
      body,
      previousBody,
      state,
      head,
      outgoing,
      revision,
      incoming: [] as PreparedRouteTarget[],
      rollback: [] as PreparedRouteTarget[],
      installed: false,
      committed: false,
      installing: false,
      cancelled,
      cancel: () => { controller.abort(); cancel(); },
      unwind: undefined as (() => void) | undefined,
    };
    this.transaction = transaction as typeof this.transaction;
    let installation: RouteBodyInstallation | undefined;
    let installed = false;
    try {
      const preparation = await this.bodyOwner!.prepare(state as object, body, controller.signal, gate);
      if (!isCurrent() || this.transaction !== transaction || !preparation.validate()) {
        throw new Error("Prepared managed route body is stale.");
      }
      if (!isCurrent() || this.transaction !== transaction) throw new Error("Route commit was superseded.");
      scroll?.capture();
      head.capturePrevious();
      (outgoing as StagedHeadCleanup | undefined)?.suspend();
      // Body and authored head are installed in this uninterrupted turn. The
      // managed body queues connected setup until every candidate target exists.
      transaction.installing = true;
      installation = preparation.install(controller.signal);
      installed = true;
      transaction.unwind = () => {
        if (!installed) return;
        gate.discard();
        installation?.restore();
        head();
        (outgoing as StagedHeadCleanup | undefined)?.resume();
        this.flushConnectedStyles();
        scroll?.rollback();
        installation?.retireCandidate();
        installed = false;
      };
      head.install();
      this.flushConnectedStyles();
      // Move the viewport while the new body and its CSS are connected, not
      // after an asynchronous connected binding can already have painted.
      if (!controller.signal.aborted && isCurrent()) scroll?.apply();
      transaction.installing = false;
      if (controller.signal.aborted) {
        this.invalidate();
        throw new Error("Route commit was superseded during installation.");
      }
      if (!isCurrent() || this.transaction !== transaction) throw new Error("Route commit was superseded during installation.");
      await Promise.race([installation.ready, cancelled]);
      if (this.transaction !== transaction) throw new Error("Route commit was superseded.");
      await Promise.race([head.bind(undefined, gate), cancelled]);
      if (!isCurrent() || this.transaction !== transaction) throw new Error("Route commit was superseded.");

      const publishState = prepareStateForRouteCommit(state as never, body as never, installation.preinstalled);
      const seal = installation.prepareFinalize();
      if (accept && !historyPublication) throw new Error("History acceptance requires prepared route publication.");
      const publishURL = historyPublication ? prepareStateForRouteCommit(historyPublication.urlState as never, historyPublication.url as never) : undefined;
      const snapshot = historyPublication ? { url: historyPublication.url, page: historyPublication.page } : undefined;
      const clientPublication = historyPublication?.client;
      const clientTarget = clientPublication?.target;
      const clientURL = clientPublication?.next.currentURL;
      const clientPage = clientPublication?.next.activePage;
      const clientStop = clientPublication?.next.stopPage;
      const pendingPages = clientPublication?.pendingPages;
      const regionIds = clientPublication?.regionIds;
      const regionId = clientPublication?.regionId;
      const routeHead = historyPublication?.routeHead;
      if (!isCurrent() || this.transaction !== transaction) throw new Error("Route commit was superseded before acceptance.");
      if (accept) this.accepting = true;
      accept?.();
      seal();
      const handoff = publishState();
      const urlHandoff = publishURL?.();
      if (snapshot) this.committedRoute = snapshot;
      if (clientTarget) {
        clientTarget.currentURL = clientURL;
        clientTarget.activePage = clientPage;
        clientTarget.stopPage = clientStop;
        if (clientStop) pendingPages?.delete(clientStop);
        if (clientPage && typeof clientPage === "object" && regionId !== undefined) regionIds?.set(clientPage, regionId);
      }
      transaction.committed = true;
      this.active = head;
      this.releasePending(head);
      if (route) this.committedBody = body as unknown[];
      if (routeHead) {
        this.base = routeHead.base;
        this.regionHead = routeHead.region;
        this.committedHead = routeHead.combined;
      }
      if (outgoing && outgoing !== head) this.retiredHeads.add(outgoing);
      this.activeBody = installation;
      installed = false;
      transaction.unwind = undefined;
      let publishHandoff: void | (() => void) = undefined;
      let publicationError: unknown;
      let publicationFailed = false;
      try { publishHandoff = publish?.(); }
      catch (error) { publicationFailed = true; publicationError = error; }
      gate.open();
      this.accepting = false;
      if (publicationFailed) this.reportAfterCommitError(publicationError);
      try { if (typeof publishHandoff === "function") publishHandoff(); }
      catch (error) { this.reportAfterCommitError(error); }
      try { gate.drain(); }
      catch (error) { this.reportAfterCommitError(error); }
      try { handoff(); }
      catch (error) { this.reportAfterCommitError(error); }
      try { urlHandoff?.(); }
      catch (error) { this.reportAfterCommitError(error); }
      try { historyPublication?.afterCommit?.(); }
      catch (error) { this.reportAfterCommitError(error); }
      try { head.finalize(); }
      catch (error) { this.reportAfterCommitError(error); }
      this.releasePending(head);
      try { installation.retirePrevious(); }
      catch (error) { this.reportAfterCommitError(error); }
    } catch (error) {
      if (transaction.committed) {
        this.reportAfterCommitError(error);
        return;
      }
      gate.discard();
      if (this.transaction === transaction) {
        const rollbackErrors: unknown[] = [];
        const rollback = (effect: () => void) => { try { effect(); } catch (failure) { rollbackErrors.push(failure); } };
        if (installation && installed) rollback(() => installation!.restore());
        rollback(() => head());
        rollback(() => (outgoing as StagedHeadCleanup | undefined)?.resume());
        rollback(() => this.flushConnectedStyles());
        rollback(() => scroll?.rollback());
        if (installation) rollback(() => installation!.retireCandidate());
        if (rollbackErrors.length) throw new AggregateError([error, ...rollbackErrors], "Route commit and rollback failed.");
      } else if (!installed) {
        try { head(); } catch (cleanupError) { this.reportAfterCommitError(cleanupError); }
      }
      throw error;
    } finally {
      if (this.transaction === transaction) this.transaction = undefined;
      cancel();
      this.accepting = false;
      const deferred = this.deferredIntents.splice(0);
      if (deferred.length) queueMicrotask(() => { for (const intent of deferred) intent(); });
    }
  }

  private reportAfterCommitError(error: unknown) {
    try { this.options.onAfterCommitError?.(error); }
    catch (callbackError) { console.error("Yvee post-commit error handler failed", callbackError); }
  }

  private async commitContent(
    state: IStateful<unknown>,
    body: unknown,
    head: StagedHeadCleanup,
    revision: number,
    isCurrent: () => boolean,
    route: boolean,
    publish?: () => void | (() => void),
    scroll?: RouteScrollCutover,
  ) {
    const outgoing = this.active;
    const previousBody = state.value;
    const incoming = await prepareRouteTargets(state as object, body);
    const rollback = await prepareRouteTargets(state as object, previousBody);
    if (!isCurrent()) { head(); throw new Error("Route commit was superseded during preparation."); }
    this.transaction?.cancel();
    let cancel!: () => void;
    const cancelled = new Promise<void>(resolve => { cancel = resolve; });
    const transaction = { body, previousBody, state, head, outgoing, revision, incoming, rollback, installed: false, cancelled, cancel };
    this.transaction = transaction;
    try {
      if (!isCurrent() || this.transaction !== transaction) throw new Error("Route commit was superseded.");
      scroll?.capture();
      transaction.head.capturePrevious();
      (outgoing as StagedHeadCleanup | undefined)?.suspend();
      transaction.installed = true;
      // Both head applicability and every registered route target change in
      // this synchronous section, before any incoming Wizard callbacks run.
      transaction.head.install();
      if (!isCurrent() || this.transaction !== transaction) throw new Error("Route commit was superseded during installation.");
      for (const target of incoming) {
        target.install();
        if (!isCurrent() || this.transaction !== transaction) throw new Error("Route commit was superseded during installation.");
      }
      this.flushConnectedStyles();
      if (isCurrent()) scroll?.apply();
      for (const target of incoming) {
        await Promise.race([target.bind(() => isCurrent() && this.transaction === transaction), cancelled]);
        if (this.transaction !== transaction) throw new Error("Route commit was superseded.");
      }
      await Promise.race([transaction.head.bind(), cancelled]);
      if (!isCurrent() || this.transaction !== transaction) throw new Error("Route commit was superseded.");
      state.value = body;
      await state.flush();
      this.active = head;
      this.releasePending(head);
      if (route) this.committedBody = body as unknown[];
      if (outgoing && outgoing !== head) this.retiredHeads.add(outgoing);
      const publishHandoff = publish?.();
      if (typeof publishHandoff === "function") publishHandoff();
      try { head.finalize(); } catch (error) { this.reportAfterCommitError(error); }
    } catch (error) {
      if (this.transaction === transaction) {
        try {
          head();
          for (const target of rollback) target.install();
          (outgoing as StagedHeadCleanup | undefined)?.resume();
          this.flushConnectedStyles();
          scroll?.rollback();
          for (const target of rollback) await target.bind(() => this.transaction === transaction);
          state.value = previousBody;
          await state.flush();
        } catch (rollbackError) {
          throw new AggregateError([error, rollbackError], "Route commit and rollback failed.");
        }
      }
      throw error;
    } finally {
      if (this.transaction === transaction) this.transaction = undefined;
      transaction.cancel();
    }
  }

  async activate(nextHead: HeadCleanup, revision: number) {
    // The active cleanup owns all nodes for its route revision, including title
    // nodes. Removing by app ID here cannot match revision-scoped owners.
    const outgoing = this.active;
    try { await nextHead.activate(); }
    catch (error) {
      nextHead();
      if (!this.options.isCurrent(revision)) throw error;
      try {
        if (this.committedBody) {
          this.options.root.value = this.committedBody;
          await this.options.root.flush();
        }
        if (this.options.isCurrent(revision) && outgoing === undefined && this.active === outgoing && this.committedHead) {
          const restored = this.stage(this.committedHead, revision);
          await restored.ready;
          if (!this.options.isCurrent(revision) || this.active !== outgoing) { restored(); throw error; }
          await restored.activate();
          if (!this.options.isCurrent(revision) || this.active !== outgoing) { restored(); throw error; }
          this.active = restored;
          this.releasePending(restored);
        }
      } catch (rollback) {
        if (rollback === error) throw error;
        throw new AggregateError([error, rollback], "Head commit and rollback failed.");
      }
      throw error;
    }
    if (!this.options.isCurrent(revision)) {
      nextHead();
      return;
    }
    // Keep the outgoing head alive until the incoming head has activated. This
    // avoids a frame with the newly committed body but neither route stylesheet.
    if (this.active === outgoing) outgoing?.();
  }

  releasePending(head: HeadCleanup) { this.pending.delete(head); }
  releaseActive() {
    this.invalidate();
    const active = this.active; this.active = undefined;
    const errors: unknown[] = [];
    for (const head of [...this.retiredHeads, ...(active ? [active] : [])]) {
      try { head(); } catch (error) { errors.push(error); }
    }
    this.retiredHeads.clear();
    try { this.activeBody?.retirePrevious(); } catch (error) { errors.push(error); }
    this.activeBody = undefined;
    if (errors.length) throw new AggregateError(errors, "Active head cleanup failed.");
  }

  retireOutgoing() {
    const errors: unknown[] = [];
    const retired = [...this.retiredHeads]; this.retiredHeads.clear();
    for (const head of retired) { try { head(); } catch (error) { errors.push(error); } }
    if (errors.length) throw new AggregateError(errors, "Previous head cleanup failed.");
  }

  discardPending() {
    const cleanups = [...this.pending]; this.pending.clear();
    const errors: unknown[] = [];
    for (const cleanup of cleanups) { try { cleanup(); } catch (error) { errors.push(error); } }
    if (errors.length) throw new AggregateError(errors, "Pending head cleanup failed.");
  }

  stage(config: HeadConfig, revision: number, documentLanguage?: string, hasAcceptedView = false): StagedHeadCleanup {
    const sequence = ++this.headSequence;
    const cleanup = applyHead(
      config,
      `${this.options.id}-r${revision}-h${sequence}`,
      {
        keepExisting: true,
        deferTitle: true,
        idSeed: `${this.options.id}:h${sequence}`,
        documentLanguage,
        baseScope: this.options.id,
        hasAcceptedView,
        ...(this.nonce === undefined ? {} : { nonce: this.nonce }),
      },
    );
    this.pending.add(cleanup);
    return cleanup as StagedHeadCleanup;
  }
}
