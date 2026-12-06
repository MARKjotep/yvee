import { scheduleState } from "./batch.core";
export { batch } from "./batch.core";
import type { Equality } from "./equality.core";
import { keyInMap, Mapper } from "@/utils";
import {
  hook,
  loaded,
  StateEffect,
  StateLoaded,
  StateHook,
  type hookFN,
  type hookM,
} from "./hook.stateful.core";
import { getElementById, type Elements } from "@/core/util/element.core";
import type { RendererDeliveryGate, RendererStateBinding, RendererStateBindingOptions } from "./renderer-binding.core";

export { shallowEqual, type Equality } from "./equality.core";

export interface StateOptions<T> extends AddEventListenerOptions {
  /** false emits on every assignment; otherwise true means unchanged. */
  equals?: Equality<T> | false;
  /** Errors are also retained until flush() observes them. */
  onError?: (error: unknown) => void;
  /** Maximum subscriber notifications in one active update drain. Omitted means unlimited. */
  feedbackLimit?: number;
}

/** Reported when a state's opt-in feedback limit suppresses further notifications. */
export class StateFeedbackError extends Error {
  constructor(readonly feedbackLimit: number) {
    super(`State feedback exceeded the configured limit of ${feedbackLimit} notifications.`);
    this.name = "StateFeedbackError";
  }
}

export { StateHook, StateEffect, StateLoaded, loaded, hook };
export type { StateHookOptions } from "./hook.stateful.core";

export type statefulValue<T extends unknown[]> = {
  [K in keyof T]: T[K] extends IStateful<infer U> ? U : T[K];
};


export interface StateUpdate {
  readonly signal: AbortSignal;
  isCurrent(): boolean;
}

type RendererStateRegistration<T> = {
  readonly element: Elements;
  readonly callback: (this: Elements, value: T, update: StateUpdate) => unknown;
  readonly phase: "update" | "loaded";
  readonly gate?: RendererDeliveryGate;
  scheduleCatchUp?: () => void;
  paused: boolean;
  retired: boolean;
  epoch: number;
  controller: AbortController;
  missedRevision?: number;
  lastRevision?: number;
  activeRevision?: number;
};

export class Stateful<T> extends EventTarget {
  private hooks: Mapper<string, (update: StateUpdate) => unknown> = new Mapper();
  private loads: hookM<any> = new Mapper();
  private states: Mapper<string, Mapper<string, (this: Elements, value: T, update: StateUpdate) => unknown>> = new Mapper();
  private scopedStates = new Map<object, { element: Elements; owner: object; callback: (this: Elements, value: T, update: StateUpdate) => unknown }>();
  private rendererStates = new Map<RendererStateBinding, RendererStateRegistration<T>>();
  protected _value: T;
  private listening = false;
  private controller = new AbortController();
  private readonly pending = new Set<Promise<void>>();
  private readonly failures: unknown[] = [];
  private feedbackNotifications = 0;
  private feedbackSuppressed = false;
  private emitting = 0;
  private revision = 0;
  private readonly skipByRevision = new Map<number, ReadonlySet<RendererStateBinding>>();
  private readonly emissionMetadata = new WeakMap<Event, { revision: number; skipped: ReadonlySet<RendererStateBinding> }>();
  private readonly emit = () => {
    this.controller.abort();
    this.controller = new AbortController();
    const feedbackLimit = this.options.feedbackLimit;
    if (feedbackLimit !== undefined) {
      if (this.feedbackSuppressed) return;
      if (this.feedbackNotifications >= feedbackLimit) {
        this.feedbackSuppressed = true;
        this.report(new StateFeedbackError(feedbackLimit));
        return;
      }
      this.feedbackNotifications++;
    }
    this.emitting++;
    try {
      const revision = this.revision;
      const skipped = this.skipByRevision.get(revision) ?? new Set<RendererStateBinding>();
      for (const key of this.skipByRevision.keys()) if (key <= revision) this.skipByRevision.delete(key);
      const event = new CustomEvent("updated", { detail: this._value });
      this.emissionMetadata.set(event, { revision, skipped });
      this.dispatchEvent(event);
    } finally {
      this.emitting--;
      this.resetFeedbackIfQuiescent();
    }
  };
  private end?: (() => void) | undefined;

  constructor(
    value: T,
    private options: StateOptions<T> = {},
  ) {
    super();
    if (options.feedbackLimit !== undefined && (!Number.isInteger(options.feedbackLimit) || options.feedbackLimit <= 0)) {
      throw new RangeError("State feedbackLimit must be a finite positive integer.");
    }
    this._value = value;
  }
  get value() {
    return this._value;
  }
  get clone() {
    return structuredClone(this._value);
  }
  set value(newValue: T) {
    const equals = this.options.equals ?? Object.is;
    if (equals !== false && equals(this._value, newValue)) return;
    this._value = newValue;
    this.dispatch();
  }

  /** Wait for current framework hooks, DOM bindings and loaded hooks; reject observed errors once. */
  async flush(): Promise<void> {
    while (this.pending.size) await Promise.all([...this.pending]);
    const failures = this.failures.splice(0);
    if (failures.length === 1) throw failures[0];
    if (failures.length) throw new AggregateError(failures, "State updates failed.");
  }

  private report(error: unknown) {
    this.failures.push(error);
    const event = new CustomEvent("error", { detail: error, cancelable: true });
    this.dispatchEvent(event);
    try {
      if (this.options.onError) this.options.onError(error);
      else if (!event.defaultPrevented) console.error("Yvee state update failed");
    } catch { console.error("Yvee state error handler failed"); }
  }

  private async update(value: T, update: StateUpdate, revision: number, skipped: ReadonlySet<RendererStateBinding>) {
    const errors: unknown[] = [];
    const attempt = async (callback: () => unknown) => {
      try { await callback(); } catch (error) { if (update.isCurrent()) errors.push(error); }
    };
    for (const [id, hook] of [...this.hooks.entries()]) {
      if (!update.isCurrent()) return;
      if (this.hooks.get(id) !== hook) continue;
      await attempt(() => hook(update));
    }
    for (const [id, bindings] of this.states) {
      const element = getElementById(id);
      if (!element || !bindings.size) { this.states.delete(id); continue; }
      for (const [entry, binding] of [...bindings.entries()]) {
        if (!update.isCurrent()) return;
        const owned = () => update.isCurrent() && this.states.get(id)?.get(entry) === binding && getElementById(id) === element;
        if (!owned()) continue;
        await attempt(() => binding.call(element, value, { signal: update.signal, isCurrent: owned }));
      }
    }
    for (const [key, binding] of [...this.scopedStates]) {
      if (!update.isCurrent()) return;
      const owned = () => update.isCurrent() && this.scopedStates.get(key) === binding && binding.owner === key && binding.element.isConnected;
      if (owned()) await attempt(() => binding.callback.call(binding.element, value, { signal: update.signal, isCurrent: owned }));
    }
    for (const [handle, binding] of [...this.rendererStates]) {
      if (binding.phase !== "update") continue;
      if (skipped.has(handle)) { if (!binding.retired) binding.missedRevision = revision; continue; }
      if (binding.paused || binding.retired || (binding.gate && !binding.gate.isOpen)) {
        if (!binding.retired && !binding.gate?.isDiscarded) {
          binding.missedRevision = revision;
          if (!binding.paused) binding.gate?.defer(binding.scheduleCatchUp!);
        }
        continue;
      }
      if (!update.isCurrent()) return;
      await attempt(() => this.runRendererBinding(handle, binding, value, revision, update));
    }
    if (!update.isCurrent()) return;
    if (!errors.length) {
      for (const [id, loaded] of [...this.loads.entries()]) {
        if (!update.isCurrent()) return;
        if (this.loads.get(id) === loaded) await attempt(loaded);
      }
      for (const [handle, binding] of [...this.rendererStates]) {
        if (binding.phase === "loaded" && !binding.paused && !binding.retired && (!binding.gate || binding.gate.isOpen) && update.isCurrent()) {
          await attempt(() => this.runRendererBinding(handle, binding, value, revision, update));
        } else if (binding.phase === "loaded" && !binding.retired && !binding.gate?.isDiscarded && (binding.paused || (binding.gate && !binding.gate.isOpen))) {
          binding.missedRevision = revision;
          if (!binding.paused) binding.gate?.defer(binding.scheduleCatchUp!);
        }
      }
      if (update.isCurrent()) this.dispatchEvent(new CustomEvent("loaded", { detail: value }));
    }
    if (errors.length === 1) throw errors[0];
    if (errors.length) throw new AggregateError(errors, "State subscribers failed.");
  }

  listen() {
    if (this.options.signal?.aborted) return () => {};
    if (!this.listening) {
      const handler = (event: Event) => {
        const controller = this.controller;
        const update: StateUpdate = { signal: controller.signal, isCurrent: () => !controller.signal.aborted };
        let stopAbort!: () => void;
        const aborted = new Promise<void>(resolve => {
          const done = () => resolve();
          controller.signal.addEventListener("abort", done, { once: true });
          stopAbort = () => controller.signal.removeEventListener("abort", done);
        });
        const emission = this.emissionMetadata.get(event);
        const work = this.update((event as CustomEvent<T>).detail, update, emission?.revision ?? this.revision, emission?.skipped ?? new Set()).catch(error => {
          if (update.isCurrent()) this.report(error);
        });
        const job = Promise.race([work, aborted]).finally(() => {
          stopAbort(); this.pending.delete(job);
          this.resetFeedbackIfQuiescent();
          this.stopListeningWhenUnused();
        });
        this.pending.add(job);
      };
      let end: () => void;
      const abort = () => end();
      this.options.signal?.addEventListener("abort", abort, { once: true });
      this.addEventListener("updated", handler, this.options);
      this.listening = true;
      end = () => {
        if (this.end !== end) return;
        const controller = this.controller;
        this.removeEventListener("updated", handler, this.options);
        this.options.signal?.removeEventListener("abort", abort);
        this.controller = new AbortController();
        this.listening = false;
        this.end = undefined;
        controller.abort();
      };
      this.end = end;
    }
    return this.end!;
  }
  private resetFeedbackIfQuiescent() {
    if (this.options.feedbackLimit !== undefined && !this.emitting && !this.pending.size) {
      this.feedbackNotifications = 0;
      this.feedbackSuppressed = false;
    }
  }
  private stopListeningWhenUnused() {
    if (!this.states.size && !this.scopedStates.size && !this.rendererStates.size && !this.hooks.size && !this.loads.size) this.end?.();
  }

  private async runRendererBinding(handle: RendererStateBinding, binding: RendererStateRegistration<T>, value: T, revision: number, update: StateUpdate) {
    if (binding.lastRevision === revision) return;
    delete binding.missedRevision;
    const epoch = binding.epoch;
    binding.activeRevision = revision;
    const current = () => update.isCurrent() && this.rendererStates.get(handle) === binding && !binding.retired && !binding.paused && (!binding.gate || binding.gate.isOpen) && binding.epoch === epoch;
    const controller = new AbortController();
    const abort = () => controller.abort();
    update.signal.addEventListener("abort", abort, { once: true });
    binding.controller.signal.addEventListener("abort", abort, { once: true });
    const managedUpdate: StateUpdate = { signal: controller.signal, isCurrent: current };
    let stopAbort!: () => void;
    const aborted = new Promise<void>(resolve => {
      const done = () => resolve();
      controller.signal.addEventListener("abort", done, { once: true });
      stopAbort = () => controller.signal.removeEventListener("abort", done);
    });
    let callback: Promise<unknown>;
    try { callback = Promise.resolve(binding.callback.call(binding.element, value, managedUpdate)); }
    catch (error) { callback = Promise.reject(error); }
    const work = callback.then(() => undefined, error => { if (current()) throw error; });
    try { await Promise.race([work, aborted]); }
    finally {
      stopAbort(); update.signal.removeEventListener("abort", abort);
      binding.controller.signal.removeEventListener("abort", abort);
      if (current()) binding.lastRevision = revision;
      if (binding.epoch === epoch && binding.activeRevision === revision) delete binding.activeRevision;
    }
  }

  /** Register a renderer-owned callback against this exact node and registration handle. */
  private registerRendererState(options: RendererStateBindingOptions<T>): RendererStateBinding {
    const binding: RendererStateRegistration<T> = {
      element: options.element, callback: options.callback, phase: options.phase,
      ...(options.gate ? { gate: options.gate } : {}),
      paused: options.paused ?? false, retired: false, epoch: 0,
      controller: new AbortController(),
    };
    const handle: RendererStateBinding = {
      pause: () => {
        if (binding.retired || binding.paused) return;
        if (binding.activeRevision !== undefined) {
          binding.missedRevision = Math.max(binding.missedRevision ?? 0, binding.activeRevision);
        }
        delete binding.activeRevision;
        binding.paused = true; binding.epoch++; binding.controller.abort(); binding.controller = new AbortController();
      },
      resume: () => {
        if (binding.retired || !binding.paused) return;
        binding.paused = false; binding.epoch++; binding.controller.abort(); binding.controller = new AbortController();
        if (binding.missedRevision === undefined) return;
        if (binding.gate && !binding.gate.isOpen) binding.gate.defer(binding.scheduleCatchUp!);
        else binding.scheduleCatchUp!();
      },
      retire: () => {
        if (binding.retired) return;
        binding.retired = true; binding.paused = true; binding.epoch++; binding.controller.abort();
        delete binding.activeRevision;
        if (this.rendererStates.get(handle) === binding) this.rendererStates.delete(handle);
        this.stopListeningWhenUnused();
      },
    };
    binding.scheduleCatchUp = () => {
      if (binding.missedRevision === undefined) return;
      const missed = binding.missedRevision;
      const epoch = binding.epoch;
      queueMicrotask(() => {
        if (this.rendererStates.get(handle) !== binding || binding.paused || binding.retired || binding.epoch !== epoch || binding.missedRevision !== missed || (binding.gate && !binding.gate.isOpen)) return;
        const stateController = this.controller;
        const update: StateUpdate = { signal: stateController.signal, isCurrent: () => !stateController.signal.aborted };
        const job = this.runRendererBinding(handle, binding, this._value, missed, update)
          .catch(error => { if (!binding.retired && !binding.paused) this.report(error); })
          .finally(() => { this.pending.delete(job); this.resetFeedbackIfQuiescent(); });
        this.pending.add(job);
      });
    };
    this.rendererStates.set(handle, binding);
    this.listen();
    return handle;
  }
  call<Q>(callback: (this: Elements, arg: T, update: StateUpdate) => Q, entry: string) {
    return async (id: string) => {
      keyInMap<Mapper<string, (this: Elements, value: T, update: StateUpdate) => unknown>>(id, this.states).set(entry, callback);
      this.listen();
      return () => {
        const entries = this.states.get(id);
        if (entries?.get(entry) === callback) entries.delete(entry);
        if (entries && !entries.size) this.states.delete(id);
        this.stopListeningWhenUnused();
      };
    };
  }
  /** Subscribe a binding to a captured element and owner token, without ID lookup. */
  callScoped<Q>(element: Elements, owner: object, callback: (this: Elements, value: T, update: StateUpdate) => Q) {
    const binding = { element, owner, callback };
    this.scopedStates.set(owner, binding);
    this.listen();
    return () => {
      if (this.scopedStates.get(owner) === binding) this.scopedStates.delete(owner);
      this.stopListeningWhenUnused();
    };
  }
  hook(callback: (update: StateUpdate) => unknown) {
    return async (id: string) => {
      this.hooks.set(id, callback);
      this.listen();
      return () => {
        if (this.hooks.get(id) === callback) this.hooks.delete(id);
        this.stopListeningWhenUnused();
      };
    };
  }
  loaded<T extends unknown[]>(callback: hookFN<T>) {
    return (id: string) => {
      this.loads.set(id, callback);
      this.listen();
      return () => {
        if (this.loads.get(id) === callback) this.loads.delete(id);
        this.stopListeningWhenUnused();
      };
    };
  }
  protected dispatch() {
    this.revision++;
    scheduleState(this.emit);
  }
}

/** @internal Register one exact renderer-owned state subscription. */
export function registerRendererState<T>(state: Stateful<T>, options: RendererStateBindingOptions<T>): RendererStateBinding {
  const internal = state as unknown as { registerRendererState(options: RendererStateBindingOptions<T>): RendererStateBinding };
  return internal.registerRendererState(options);
}

/**
 * Assign a route candidate without notifying observers yet. The returned handoff
 * schedules the ordinary state notification after the caller has published all
 * related commit fields and receipts.
 *
 * @internal
 */
export function assignStateForRouteCommit<T>(state: Stateful<T>, value: T, preinstalled?: readonly RendererStateBinding[]): () => void {
  return prepareStateForRouteCommit(state, value, preinstalled)();
}

/** Evaluate equality before publication; the returned operation performs the assignment once. @internal */
export function prepareStateForRouteCommit<T>(state: Stateful<T>, value: T, preinstalled?: readonly RendererStateBinding[]): () => () => void {
  const internals = state as unknown as {
    _value: T;
    options: StateOptions<T>;
    revision: number;
    skipByRevision: Map<number, ReadonlySet<RendererStateBinding>>;
    dispatch(): void;
  };
  const equals = internals.options.equals ?? Object.is;
  const unchanged = equals !== false && equals(internals._value, value);
  const skipped = preinstalled?.length ? new Set(preinstalled) : undefined;
  let published = false;
  return () => {
    if (published) return () => {};
    published = true;
    if (unchanged) return () => {};
    internals._value = value;
    const revision = ++internals.revision;
    let handedOff = false;
    return () => {
      if (handedOff) return;
      handedOff = true;
      if (internals.revision !== revision) return;
      if (skipped) internals.skipByRevision.set(revision + 1, skipped);
      internals.dispatch();
    };
  };
}

export class SetStateful<T extends unknown> extends Stateful<Set<T>> {
  constructor(vals: T[], options: AddEventListenerOptions = {}) {
    super(new Set(vals), options);
  }
  add(val: T) {
    if (this._value.has(val)) return;

    this._value.add(val);
    this.dispatch();
  }
  delete(val: T) {
    if (!this._value.has(val)) return;
    this._value.delete(val);
    this.dispatch();
  }
  has(val: T) {
    return this._value.has(val);
  }
  clear() {
    if (!this._value.size) return;
    this._value.clear();
    this.dispatch();
  }
}

export class RecStateful<T extends {}> extends Stateful<T> {
  constructor(val: T, options: AddEventListenerOptions = {}) {
    super(val, options);
  }
  set<X extends keyof T>(t: X, value: T[X]): void {
    const cval = this._value[t];
    if (!Object.hasOwn(this._value, t) || !Object.is(cval, value)) {
      if (t === "__proto__") {
        Object.defineProperty(this._value, t, {
          value,
          writable: true,
          enumerable: true,
          configurable: true,
        });
      } else {
        this._value[t] = value;
      }
      this.dispatch();
    }
  }
  delete(t: keyof T) {
    if (Object.hasOwn(this._value, t)) {
      delete this._value[t];
      this.dispatch();
    }
  }
  entries() {
    return Object.entries(this._value);
  }
}

export type IRecStateful<T extends {}> = IStateful<T> & {
  set: RecStateful<T>["set"];
  delete: RecStateful<T>["delete"];
  entries: RecStateful<T>["entries"];
};

export type ISetStateful<T extends unknown> = IStateful<Set<T>> & {
  add: SetStateful<T>["add"];
  delete: SetStateful<T>["delete"];
  has: SetStateful<T>["has"];
  clear: SetStateful<T>["clear"];
};

export type IStateful<T> = {
  value: Stateful<T>["value"];
  clone: Stateful<T>["clone"];
  flush: Stateful<T>["flush"];
};

export function State<T>(
  value: T,
  options: StateOptions<T> = {},
): IStateful<T> {
  return new Stateful(value, options);
}

export function SetState<T extends unknown>(
  value: T[],
  options: AddEventListenerOptions = {},
): ISetStateful<T> {
  return new SetStateful<T>(value, options);
}

export function RecState<T extends {}>(
  value: T,
  options: AddEventListenerOptions = {},
): IRecStateful<T> {
  return new RecStateful<T>(value, options);
}

/**
 * @deprecated Prefer State(value, { equals: false }).
 * Legacy convenience: by default emit on every assignment. Prefer State with equals: false.
 */
export function QState<T>(value: T, verify: boolean = false): IStateful<T> {
  return State(value, { equals: verify ? Object.is : false });
}
