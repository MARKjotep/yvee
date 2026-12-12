import { type Elements, clearScopedElement, getElementById, IDNotConnected, registerScopedElement, reserveScopedElement, resolveElementInRoot, unregisterScopedElement } from "@/core/util/element.core";
import { registerRendererState, Stateful } from "@/core/state/stateful.core";
import type { RendererDeliveryGate, RendererStateBinding } from "@/core/state/renderer-binding.core";
import type { CATT, RendererBindingPlan } from "./cat.dom";
import type { ManagedRendererOwnerContext } from "./route-ownership.dom";
import {
  isArray,
  isFunction,
  keyInMap,
  keyInMapArray,
  Mapper,
  type maybePromise,
} from "@/utils";

type windowEvents = Mapper<
  string,
  (e?: HTMLElement, t?: EventTarget | null) => maybePromise<void>
>;
type documentEvents = windowEvents;
type watchType = [
  (...args: any[]) => void,
  Stateful<any>[],
  boolean?,
  boolean?,
];

const nativeListeners = new Map<Elements, Set<() => void>>();

const listener = (E: Elements, type: string, fn: (...arg: any) => void) => {
  E.addEventListener(type, fn);
  let active = true;
  const cleanup = () => {
    if (!active) return;
    active = false;
    E.removeEventListener(type, fn);
    const listeners = nativeListeners.get(E);
    listeners?.delete(cleanup);
    if (listeners?.size === 0) nativeListeners.delete(E);
  };
  let listeners = nativeListeners.get(E);
  if (!listeners) nativeListeners.set(E, listeners = new Set());
  listeners.add(cleanup);
  return cleanup;
};

function releaseDetachedNativeListeners() {
  for (const [element, cleanups] of nativeListeners) {
    if (element.isConnected) continue;
    for (const cleanup of [...cleanups]) cleanup();
  }
}

function findOwnedElement(id: string): Elements | undefined {
  if (typeof document === "undefined") return;
  const matches = Array.from(document.querySelectorAll("[data-yv-keyed]"))
    .filter(element => element.getAttribute("data-yv-keyed") === id);
  if (matches.length > 1) throw new Error("A keyed list ownership marker must be unique in the document.");
  return matches[0] as Elements | undefined;
}

export class OZ {
  private readonly scopedTargets = new Map<string, string | undefined>();
  private readonly pendingTargets = new Set<string>();
  private readonly pendingOwners = new Set<string>();
  private readonly owners = new Map<string, (element: Elements, managed?: boolean, ownerContext?: ManagedRendererOwnerContext) => () => void>();
  private readonly activeOwners = new Map<string, { element: Elements; cleanup: () => void }>();
  private readonly tokens = new Map<string, object>();
  private readonly stageOwners = new Map<string, object>();
  private events: Mapper<string, Mapper<string, (...arg: any) => any>> =
    new Mapper();
  private states: Mapper<string, ((id: string) => Promise<() => void>)[]> =
    new Mapper();
  private readonly bindingPlans = new Map<string, RendererBindingPlan[]>();
  /** Exact source records preserved by this plan, including nested OZ.push calls. */
  get bindings(): readonly RendererBindingPlan[] { return [...this.bindingPlans.values()].flat(); }
  /** Split managed resources into layout and exact content-target lifetimes. */
  partitionByContentTarget(root: ParentNode & { readonly nodeType: number }, layoutTarget?: Element) {
    const resolve = (key: string, keyed = false) => {
      const found = resolveElementInRoot(root, key, { required: false });
      if (found) return found;
      if (!keyed) throw new Error(`Managed renderer target '${key}' is missing in the captured root.`);
      const escaped = key.replace(/\\/g, "\\\\").replace(/"/g, "\\\"");
      const selector = `[data-yv-keyed="${escaped}"]`;
      const rootElement = root.nodeType === 1 ? root as Element : undefined;
      const matches = new Set<Element>();
      if (rootElement?.matches(selector)) matches.add(rootElement);
      for (const element of Array.from(root.querySelectorAll(selector))) matches.add(element);
      if (matches.size !== 1) throw new Error(`Managed renderer target '${key}' is missing or ambiguous in the captured root.`);
      return [...matches][0] as Elements;
    };
    const contentRoots = new Set<Element>();
    for (const binding of this.bindings) {
      if (!binding.contentTarget) continue;
      const element = resolve(binding.contentTarget.id);
      contentRoots.add(element);
    }
    // Each keyed row owns all of its bindings and hooks, even when a row
    // does not itself contain a content writer. This lets removal retire the
    // exact row without retiring the surrounding list generation.
    const rowRoots = new Set<Element>();
    const rootElement = root.nodeType === 1 ? root as Element : undefined;
    if (rootElement?.matches("[data-yv-row]")) rowRoots.add(rootElement);
    for (const element of Array.from(root.querySelectorAll("[data-yv-row]"))) rowRoots.add(element);
    for (const element of rowRoots) contentRoots.add(element);
    const keyedRoots = new Set<Element>();
    for (const id of this.owners.keys()) keyedRoots.add(resolve(id, true));
    for (const element of keyedRoots) contentRoots.add(element);
    const groupFor = (element: Element, ownContentWriter = false) => {
      if ((ownContentWriter || rowRoots.has(element) || keyedRoots.has(element)) && contentRoots.has(element)) return element;
      let closest: Element | undefined;
      for (const candidate of contentRoots) {
        if (candidate === element || !candidate.contains(element)) continue;
        if (!closest || closest.contains(candidate)) closest = candidate;
      }
      return closest;
    };
    const groups = new Map<Element | undefined, OZ>();
    const group = (target: Element | undefined) => {
      let result = groups.get(target);
      if (!result) groups.set(target, result = new OZ());
      return result;
    };
    const ownerGroup = (target: Element | undefined) => group(target ?? layoutTarget);
    for (const binding of this.bindings) {
      const element = resolve(binding.nodeKey, this.owners.has(binding.nodeKey));
      const target = groupFor(element, !!binding.contentTarget);
      const part = ownerGroup(target);
      const rows = part.bindingPlans.get(binding.nodeKey) ?? [];
      part.bindingPlans.set(binding.nodeKey, [...rows, binding]);
    }
    for (const [key, rowScope] of this.scopedTargets) ownerGroup(groupFor(resolve(key))).scopedTargets.set(key, rowScope);
    for (const [id, events] of this.events) {
      const part = ownerGroup(groupFor(resolve(id)));
      const copied = new Mapper<string, (...arg: any[]) => any>();
      for (const [type, callback] of events) copied.set(type, callback);
      part.events.set(id, copied);
    }
    for (const [id, activate] of this.owners) ownerGroup(groupFor(resolve(id, true))).owners.set(id, activate);
    return [...groups].map(([target, plan]) => ({ target, plan }));
  }
  /** Acquires the captured plan against one exact root. Legacy RPS remains available. */
  bindRendererGeneration(root: ParentNode & { readonly nodeType: number }, signal?: AbortSignal, autoResume = true, ownerContext?: ManagedRendererOwnerContext, deliveryGate?: RendererDeliveryGate) {
    const gate = deliveryGate ?? ownerContext?.gate;
    const nodes = root.nodeType === 1 ? [root as Node] : Array.from((root as DocumentFragment).childNodes);
    const handles: RendererStateBinding[] = [];
    const handlesBySource = new Map<object, RendererStateBinding[]>();
    const cleanups: (() => void)[] = [];
    let paused = true;
    let retired = false;
    let adopted = false;
    let epoch = 0;
    let setupPending = true;
    let controller = new AbortController();
    const abort = () => generation.pause();
    const resolve = (key: string) => {
      const element = resolveElementInRoot(root, key, { required: false });
      if (element) return element;
      const escaped = key.replace(/\\/g, "\\\\").replace(/"/g, "\\\"");
      const selector = `[data-yv-keyed="${escaped}"]`;
      const rootElement = root.nodeType === 1 ? root as Element : undefined;
      const matches = new Set<Element>();
      if (rootElement?.matches(selector)) matches.add(rootElement);
      for (const match of Array.from(root.querySelectorAll(selector))) matches.add(match);
      if (matches.size !== 1) throw new Error(`DOM target '${key}' is missing or duplicated in the captured root.`);
      return [...matches][0] as Elements;
    };
    const cancelled = () => !adopted && !!signal?.aborted;
    const release = (cleanup: () => void) => {
      if (retired || cancelled()) cleanup();
      else cleanups.push(cleanup);
    };
    const plans = this.bindings;
    const setup = async () => {
      const setupEpoch = epoch;
      for (const [key, rowScope] of this.scopedTargets) {
        if (retired || cancelled() || epoch !== setupEpoch) break;
        const element = resolveElementInRoot(root, key, { required: true })!;
        if (rowScope) {
          const escaped = rowScope.replace(/\\/g, "\\\\").replace(/"/g, "\\\"");
          const selector = `[data-yv-row="${escaped}"]`;
          const rootElement = root.nodeType === 1 ? root as Element : undefined;
          const rows = new Set<Element>();
          if (rootElement?.matches(selector)) rows.add(rootElement);
          for (const row of Array.from(root.querySelectorAll(selector))) rows.add(row);
          if (rows.size !== 1 || ![...rows][0]!.contains(element)) {
            throw new Error(`Scoped DOM target '${key}' is missing, duplicated, or outside its keyed row.`);
          }
        }
        release(registerScopedElement(key, element));
      }
      for (const plan of plans) {
        if (retired || cancelled() || epoch !== setupEpoch) break;
        const acquireDescriptor = (plan.setup as typeof plan.setup & { acquireDescriptor?: () => () => void }).acquireDescriptor;
        if (acquireDescriptor) release(acquireDescriptor());
        const element = resolve(plan.nodeKey);
        const handle = registerRendererState(plan.source, {
          element, callback: ownerContext ? function (value, update) {
            ownerContext.sweepDisconnectedKeyedOwners();
            const result = plan.callback.call(this, value, update);
            if (result != null && (typeof result === "object" || typeof result === "function") && typeof (result as PromiseLike<unknown>).then === "function") return Promise.resolve(result).then(value => {
              ownerContext.sweepDisconnectedKeyedOwners();
              return value;
            });
            ownerContext.sweepDisconnectedKeyedOwners();
            return result;
          } : plan.callback, phase: plan.phase, paused: true, ...(gate ? { gate } : {}),
        });
        handles.push(handle);
        const sourceHandles = handlesBySource.get(plan.source) ?? [];
        sourceHandles.push(handle);
        handlesBySource.set(plan.source, sourceHandles);
      }
      // Bind imperative hooks and direct listeners to the same captured nodes.
      for (const [id, events] of this.events) {
        if (retired || cancelled() || epoch !== setupEpoch) break;
        const element = resolve(id);
        const ready = events.get("ready");
        const elementHook = events.get("element");
        const installHook = async (hook?: (...args: any[]) => any) => {
          if (!hook) return;
          const hookController = controller;
          let stopAbort!: () => void;
          const cancellation = new Promise<"cancelled">(resolveCancel => {
            const cancel = () => resolveCancel("cancelled");
            hookController.signal.addEventListener("abort", cancel, { once: true });
            stopAbort = () => hookController.signal.removeEventListener("abort", cancel);
          });
          const hookWork = Promise.resolve().then(() => hook.apply(element, [element])).then(result => {
            if (typeof result !== "function") return;
            if (retired || cancelled() || epoch !== setupEpoch || hookController.signal.aborted) result();
            else release(result);
          });
          try {
            await Promise.race([hookWork, cancellation]);
          } finally {
            stopAbort();
          }
        };
        await installHook(ready);
        if (retired || cancelled() || epoch !== setupEpoch) break;
        await installHook(elementHook);
        if (retired || cancelled() || epoch !== setupEpoch) break;
        for (const type of ["state", "states"] as const) {
          const watch = events.get(type);
          if (!watch) continue;
          const result = await watch.apply(element, [element]);
          if (retired || cancelled() || epoch !== setupEpoch) break;
          const groups = Array.isArray(result?.[0]) ? result : [result];
          for (const group of groups) {
            if (!group?.[0] || !group[1]?.length) continue;
            const [callback, sources, initial, loaded] = group;
            const states = Array.isArray(sources) ? sources : [sources];
            const invoke = () => callback(...states.map((state: Stateful<unknown>) => state.value));
            if (initial) await invoke();
            if (retired || cancelled() || epoch !== setupEpoch) break;
            for (const source of states) {
              handles.push(registerRendererState(source, {
                element,
                callback: function (_value, update) { return callback(...states.map((state: Stateful<unknown>) => state.value), update); },
                phase: loaded ? "loaded" : "update",
                paused: true,
                ...(gate ? { gate } : {}),
              }));
            }
          }
        }
        if (retired || cancelled() || epoch !== setupEpoch) break;
        for (const [type, callback] of events) {
          if (["ready", "element", "state", "states"].includes(type)) continue;
          if (["resize", "beforeunload", "popstate"].includes(type) || type.startsWith("win") || type.startsWith("doc")) {
            const target: EventTarget = type.startsWith("doc") || type === "paste" ? document : window;
            const actualType = type.startsWith("win") || type.startsWith("doc") ? type.slice(3) : type;
            const listenerCallback = (event: Event) => {
              if (!paused && !retired && !controller.signal.aborted && (!gate || gate.isOpen)) void callback.call(element, event);
            };
            target.addEventListener(actualType, listenerCallback);
            release(() => target.removeEventListener(actualType, listenerCallback));
          } else {
            const listenerCallback = (event: Event) => {
              if (!paused && !retired && !controller.signal.aborted && (!gate || gate.isOpen)) void callback.call(element, event);
            };
            element.addEventListener(type, listenerCallback);
            release(() => element.removeEventListener(type, listenerCallback));
          }
        }
      }
      for (const [id, activate] of this.owners) {
        if (retired || cancelled() || epoch !== setupEpoch) break;
        const escaped = id.replace(/\\/g, "\\\\").replace(/"/g, "\\\"");
        const selector = `[data-yv-keyed="${escaped}"]`;
        const rootElement = root.nodeType === 1 ? root as Element : undefined;
        const candidates = new Set<Element>();
        if (rootElement?.matches(selector)) candidates.add(rootElement);
        for (const element of Array.from(root.querySelectorAll(selector))) candidates.add(element);
        if (candidates.size !== 1) throw new Error(`Keyed list owner '${id}' is missing or duplicated in the captured root.`);
        const element = [...candidates][0] as Elements;
        const cleanup = activate(element, true, ownerContext);
        if (ownerContext) release(ownerContext.trackKeyedOwner(element, () => !paused && !retired && (!gate || gate.isOpen)));
        release(cleanup);
      }
      if (autoResume && !retired && !cancelled() && epoch === setupEpoch) generation.resume();
    };
    const generation = {
      root: { nodes },
      get preinstalled() { return [...handles]; },
      registrationsFor(source: object) { return [...(handlesBySource.get(source) ?? [])]; },
      ready: Promise.resolve().then(setup).finally(() => { setupPending = false; }),
      pause() {
        if (retired || (paused && !setupPending)) return;
        paused = true; epoch++; controller.abort();
        for (const handle of handles) handle.pause();
      },
      resume() {
        if (retired || !paused) return;
        paused = false; epoch++;
        controller = new AbortController();
        for (const handle of handles) handle.resume();
      },
      adopt() {
        adopted = true;
        signal?.removeEventListener("abort", abort);
      },
      retire() {
        if (retired) return;
        retired = true; paused = true; epoch++; controller.abort();
        signal?.removeEventListener("abort", abort);
        const errors: unknown[] = [];
        for (const handle of handles.splice(0)) try { handle.retire(); } catch (error) { errors.push(error); }
        handlesBySource.clear();
        for (const cleanup of cleanups.splice(0).reverse()) try { cleanup(); } catch (error) { errors.push(error); }
        if (errors.length) throw new AggregateError(errors, "Renderer generation cleanup failed.");
      },
    };
    signal?.addEventListener("abort", abort, { once: true });
    return generation;
  }
  private windowEvents: Mapper<string, windowEvents> = new Mapper();
  private documentEvents: Mapper<string, documentEvents> = new Mapper();
  private readonly windowListenerStops = new Map<string, () => void>();
  private readonly documentListenerStops = new Map<string, () => void>();
  private resetST: Mapper<string, (() => void)[]> = new Mapper();
  private resetEV: Mapper<string, (() => void)[]> = new Mapper();
  get keys() {
    return [...new Set([...this.states.keys(), ...this.events.keys()])];
  }
  get ownerKeys() { return [...this.owners.keys()]; }
  addOwner(id: string, activate: (element: Elements, managed?: boolean, ownerContext?: ManagedRendererOwnerContext) => () => void) {
    this.owners.set(id, activate);
    this.pendingOwners.add(id);
    return this;
  }
  addScopedTarget(id: string, rowScope?: string) { this.scopedTargets.set(id, rowScope); this.pendingTargets.add(id); return this; }
  set(catt: CATT) {
    const { id, events, states, bindingPlans } = catt;
    if (id) {
      if (events.size) this.events.set(id, events);
      if (states.length) this.states.set(id, states);
    }
    for (const binding of bindingPlans) {
      const current = this.bindingPlans.get(binding.nodeKey) ?? [];
      this.bindingPlans.set(binding.nodeKey, [...current, binding]);
    }
    return this;
  }
  push(_OZ: this) {
    _OZ.scopedTargets.forEach((scope, id) => { this.scopedTargets.set(id, scope); this.pendingTargets.add(id); });
    _OZ.bindingPlans.forEach((bindings, id) => {
      const current = this.bindingPlans.get(id) ?? [];
      this.bindingPlans.set(id, [...current, ...bindings]);
    });
    _OZ.owners.forEach((activate, id) => { this.owners.set(id, activate); this.pendingOwners.add(id); });
    _OZ.events.forEach((event, id) => {
      event.forEach((fn, type) => {
        keyInMap<Mapper<string, (...arg: any) => any>>(id, this.events).set(
          type,
          fn,
        );
      });
    });
    _OZ.states.forEach((states, id) => {
      keyInMapArray<((id: string) => Promise<() => void>)[]>(
        id,
        this.states,
      ).push(...states);
    });

    return this;
  }
  async stage(isCurrent: () => boolean = () => true, stageOwner?: object) {
    const owns = (id: string) => isCurrent() && (!stageOwner || this.stageOwners.get(id) === stageOwner);
    releaseDetachedNativeListeners();
    // Capture this staging batch before awaiting user callbacks; later batches may stage concurrently.
    const targets = [...this.pendingTargets];
    const owners = [...this.pendingOwners].map(id => [id, this.owners.get(id)!] as const);
    const events = [...this.events.entries()];
    const states = [...this.states.entries()];
    for (const id of targets) this.pendingTargets.delete(id);
    for (const [id] of owners) this.pendingOwners.delete(id);
    for (const id of targets) {
      if (!owns(id)) return this;
      const rowScope = this.scopedTargets.get(id);
      reserveScopedElement(id);
      const matches = typeof document === "undefined" ? [] : Array.from(document.querySelectorAll(`[data-yv-node="${CSS.escape(id)}"]`));
      const roots = rowScope && typeof document !== "undefined" ? Array.from(document.querySelectorAll(`[data-yv-row="${CSS.escape(rowScope)}"]`)) : [];
      const validRow = !rowScope || matches.length === 1 && roots.length === 1 && (roots[0] === matches[0] || roots[0]!.contains(matches[0]!));
      if (matches.length !== 1 || !validRow) {
        clearScopedElement(id);
        throw new Error(`Scoped DOM target '${id}' is missing, duplicated, or outside its keyed row.`);
      }
      registerScopedElement(id, matches[0] as Elements);
    }
    // stage states

    // state events;

    for (const [id, ev] of events) {
      if (!owns(id)) return this;
      this.events.delete(id);
      const E = getElementById(id);
      if (!E) {
        continue;
      }

      const token = {}; this.tokens.set(id, token);
      const owned = () => owns(id) && this.tokens.get(id) === token && getElementById(id) === E;
      const retain = (cleanup: () => void) => { if (owned()) keyInMapArray<(() => void)[]>(id, this.resetEV).push(cleanup); else cleanup(); };
      const eread = ev.get("ready");
      if (eread) {
        const er = await eread.apply(E, [E]);
        if (isFunction(er)) {
          retain(er);
        }
      }

      if (!owned()) return this;
      let ctr = 0;
      for (const [type, event] of ev.entries()) {
        if (!owned()) return this;
        switch (type) {
          case "ready":
            break;
          case "element":
            {
              const cleanup = await event.apply(E, [E]);
              if (isFunction(cleanup)) {
                retain(cleanup);
              }
            }
            break;
          case "states":
          case "state":
            const it = (await event.apply(E, [E])) as watchType | watchType[];

            if (!owned()) return this;
            const fiit = isArray(it[0])
              ? (it as watchType[])
              : it[0]
                ? ([it] as watchType[])
                : [];

            if (!fiit.length) break;

            for (const fi of fiit) {
              const [cb, statefuls, ini, isloaded] = fi;
              if (!statefuls || statefuls.length === 0) continue;

              const sst = isArray(statefuls) ? statefuls : [statefuls];
              if (!sst.length) break;

              const smap = () => sst.map((st) => st.value);
              const handler = () => cb(...smap());

              if (ini) await handler();
              if (!owned()) return this;

              if (isloaded) {
                for (const st of sst) {
                  keyInMapArray<(() => void)[]>(id, this.resetST).push(
                    st.loaded(handler)(`${id}_loaded${ctr++}`),
                  );
                }
                continue;
              }

              for (const st of sst) {
                const stop = await st.call(handler, `${id}_state${ctr}`)(id);
                if (!owned()) { stop(); return this; }
                keyInMapArray<(() => void)[]>(id, this.resetST).push(stop);
              }

              ctr++;
            }

            break;
          case "paste":
            if (type.startsWith("doc")) {
              const tp = type.replace(/^doc/, "");
              this.documentEvents.init(tp, new Mapper()).set(id, event);
            } else {
              this.documentEvents.init(type, new Mapper()).set(id, event);
            }
            break;
          case "resize":
          case "beforeunload":
          case "popstate":
            this.windowEvents.init(type, new Mapper()).set(id, event);
            break;
          default:
            if (type.startsWith("win")) {
              const tp = type.replace(/^win/, "");
              this.windowEvents.init(tp, new Mapper()).set(id, event);
            } else {
              keyInMapArray<(() => void)[]>(id, this.resetEV).push(
                listener(E, type, event),
              );
            }
        }
      }
    }

    this.processWindowEvents;
    this.processDocumentEvents;

    for (const [id, v] of states) {
      if (!owns(id)) return this;
      this.states.delete(id);
      if (!getElementById(id)) continue;

      const token = this.tokens.get(id) ?? {}; this.tokens.set(id, token);
      for (const f of v) {
        const stop = await f(id);
        if (!owns(id) || this.tokens.get(id) !== token) { stop(); return this; }
        keyInMapArray<(() => void)[]>(id, this.resetST).push(stop);
      }
    }

    for (const [id, activate] of owners) {
      if (!owns(id)) return this;
      const element = findOwnedElement(id);
      if (!element) throw new Error(`Keyed list owner '${id}' is missing from the rendered tree.`);
      const active = this.activeOwners.get(id);
      if (active?.element === element) continue;
      if (active) {
        this.activeOwners.delete(id);
        active.cleanup();
      }
      const cleanup = activate(element);
      this.activeOwners.set(id, { element, cleanup });
    }

    return this;
  }
  // call once
  get processWindowEvents() {
    //

    const WinListener = (evnt: string, wt: windowEvents) => {
      let ticking = false;

      const _scrll = (e: Event) => {
        if (!ticking) {
          window.requestAnimationFrame(() => {
            wt.forEach((cb, id) => {
              const D = getElementById(id);
              if (D) {
                cb.call(D, e as any);
              } else {
                this.windowEvents.get(evnt)?.delete(id);
              }
            });

            ticking = false;
          });
          ticking = true;
        }
      };

      const _cb = (e: Event) => {
        wt.forEach((cb, id) => {
          const D = getElementById(id);
          if (D) {
            cb.call(D, e as any);
          } else {
            this.windowEvents.get(evnt)?.delete(id);
          }
        });
      };

      window.addEventListener(evnt, evnt === "scroll" ? _scrll : _cb);
      return () => {
        window.removeEventListener(evnt, evnt === "scroll" ? _scrll : _cb);
      };
    };
    this.windowEvents.forEach((st, evnt) => {
      if (st.size) {
        if (!this.windowListenerStops.has(evnt)) this.windowListenerStops.set(evnt, WinListener(evnt, st));
      } else if (this.windowListenerStops.has(evnt)) {
        this.windowListenerStops.get(evnt)!();
        this.windowListenerStops.delete(evnt);
      }
    });

    return this;
  }

  get processDocumentEvents() {
    //

    const DocListener = (evnt: string, wt: documentEvents) => {
      let ticking = false;

      const _scrll = (e: Event) => {
        if (!ticking) {
          window.requestAnimationFrame(() => {
            wt.forEach((cb, id) => {
              const D = getElementById(id);
              if (D) {
                cb.call(D, e as any);
              } else {
                this.documentEvents.get(evnt)?.delete(id);
              }
            });

            ticking = false;
          });
          ticking = true;
        }
      };

      const _cb = (e: Event) => {
        wt.forEach((cb, id) => {
          const D = getElementById(id);
          if (D) {
            cb.call(D, e as any);
          } else {
            this.documentEvents.get(evnt)?.delete(id);
          }
        });
      };

      document.addEventListener(evnt, evnt === "scroll" ? _scrll : _cb);
      return () => {
        document.removeEventListener(evnt, evnt === "scroll" ? _scrll : _cb);
      };
    };
    this.documentEvents.forEach((st, evnt) => {
      if (st.size) {
        if (!this.documentListenerStops.has(evnt)) this.documentListenerStops.set(evnt, DocListener(evnt, st));
      } else if (this.documentListenerStops.has(evnt)) {
        this.documentListenerStops.get(evnt)!();
        this.documentListenerStops.delete(evnt);
      }
    });

    return this;
  }
  reset(id: string[]) {
    const errors: unknown[] = [];
    id.forEach((st) => {
      this.pendingTargets.delete(st);
      this.stageOwners.delete(st);
      if (this.scopedTargets.delete(st)) unregisterScopedElement(st);
      this.tokens.delete(st);
      this.events.delete(st); this.states.delete(st);
      this.bindingPlans.delete(st);
      this.windowEvents.forEach((wt, ky) => {
        if (wt.has(st)) {
          wt.delete(st);
        }
      });

      this.documentEvents.forEach((wt, ky) => {
        if (wt.has(st)) {
          wt.delete(st);
        }
      });
      //

      for (const cleanup of [...(this.resetEV.get(st) ?? []), ...(this.resetST.get(st) ?? [])]) {
        try {
          cleanup();
        } catch (error) {
          errors.push(error);
        }
      }
      // delete after reset
      this.resetST.delete(st);
      this.resetEV.delete(st);
    });

    this.processWindowEvents;
    this.processDocumentEvents;

    if (errors.length) {
      throw new AggregateError(errors, "One or more OZ element cleanups failed.");
    }

    return this;
  }

  resetScope(prefix: string) {
    const ids = new Set<string>([
      ...this.scopedTargets.keys(),
      ...this.tokens.keys(),
      ...this.events.keys(),
      ...this.states.keys(),
      ...this.resetEV.keys(),
      ...this.resetST.keys(),
    ]);
    for (const group of [...this.windowEvents.values(), ...this.documentEvents.values()]) {
      for (const id of group.keys()) ids.add(id);
    }

    const scopedIds = [...ids].filter((id) => id === prefix || id.startsWith(`${prefix}-`));
    const errors: unknown[] = [];
    try { this.reset(scopedIds); } catch (error) { errors.push(error); }
    try { this.resetOwners(id => id === prefix || id.startsWith(`${prefix}-`)); } catch (error) { errors.push(error); }
    if (errors.length === 1) throw errors[0];
    if (errors.length) throw new AggregateError(errors, "Keyed scope cleanup failed.");
    return this;
  }

  private resetOwners(select: (id: string) => boolean) {
    const errors: unknown[] = [];
    for (const [id, active] of [...this.activeOwners]) {
      if (!select(id) || this.activeOwners.get(id) !== active) continue;
      this.activeOwners.delete(id);
      try { active.cleanup(); } catch (error) { errors.push(error); }
    }
    for (const id of [...this.owners.keys()]) if (select(id)) { this.owners.delete(id); this.pendingOwners.delete(id); }
    if (errors.length) throw new AggregateError(errors, "Keyed owner cleanup failed.");
  }

  private resetDisconnectedOwners() {
    this.resetOwners(id => {
      const active = this.activeOwners.get(id);
      return !!active && (!active.element.isConnected || active.element.getAttribute("data-yv-keyed") !== id);
    });
  }
  /*
    -------------------------
    reset - push - stage
    -------------------------
    */
  async RPS(oz?: this, isCurrent: () => boolean = () => true) {
    if (!isCurrent()) return this;
    const ids: string[] = IDNotConnected();
    this.reset(ids);
    this.resetDisconnectedOwners();

    if (oz) {
      const zk = oz.keys;
      const ownerKeys = oz.ownerKeys;
      if (zk.length || ownerKeys.length) {
        if (zk.length) this.reset(zk);
        const stageOwner = {};
        for (const id of new Set([...zk, ...ownerKeys])) this.stageOwners.set(id, stageOwner);
        try {
          await this.push(oz).stage(isCurrent, stageOwner);
        } catch (primaryError) {
          const rollbackErrors: unknown[] = [];
          const ownedIds = zk.filter(id => this.stageOwners.get(id) === stageOwner);
          try { if (ownedIds.length) this.reset(ownedIds); } catch (error) { rollbackErrors.push(error); }
          try {
            const owners = new Set(ownerKeys);
            this.resetOwners(id => owners.has(id) && this.stageOwners.get(id) === stageOwner);
          } catch (error) { rollbackErrors.push(error); }
          if (rollbackErrors.length) {
            throw new AggregateError(
              [primaryError, ...rollbackErrors],
              "OZ staging failed and rollback encountered cleanup errors.",
            );
          }
          throw primaryError;
        }
      }
    }

    this.processWindowEvents;
    this.processDocumentEvents;

    return this;
  }

}

// Only the empty registry allocation is droppable. Keep construction free of
// registrations and effects; staging, event binding and cleanup happen on use.
export const Wizard = /* @__PURE__ */ new OZ();

/** Internal managed acquisition entry point; standalone callers retain RPS. */
export function bindRendererGeneration(
  plan: OZ,
  root: ParentNode & { readonly nodeType: number },
  signal?: AbortSignal,
  autoResume = true,
  ownerContext?: ManagedRendererOwnerContext,
) {
  return plan.bindRendererGeneration(root, signal, autoResume, ownerContext);
}
