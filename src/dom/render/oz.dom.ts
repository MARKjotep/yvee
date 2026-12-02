import { type Elements, clearScopedElement, getElementById, IDNotConnected, registerScopedElement, reserveScopedElement, unregisterScopedElement } from "@/$/query.$";
import { Stateful } from "@/core/state/stateful.core";
import type { CATT } from "./cat.dom";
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
  private readonly owners = new Map<string, (element: Elements) => () => void>();
  private readonly activeOwners = new Map<string, { element: Elements; cleanup: () => void }>();
  private readonly tokens = new Map<string, object>();
  private events: Mapper<string, Mapper<string, (...arg: any) => any>> =
    new Mapper();
  private states: Mapper<string, ((id: string) => Promise<() => void>)[]> =
    new Mapper();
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
  addOwner(id: string, activate: (element: Elements) => () => void) {
    this.owners.set(id, activate);
    this.pendingOwners.add(id);
    return this;
  }
  addScopedTarget(id: string, rowScope?: string) { this.scopedTargets.set(id, rowScope); this.pendingTargets.add(id); return this; }
  set(catt: CATT) {
    const { id, events, states } = catt;
    if (id) {
      if (events.size) this.events.set(id, events);
      if (states.length) this.states.set(id, states);
    }
    return this;
  }
  push(_OZ: this) {
    _OZ.scopedTargets.forEach((scope, id) => { this.scopedTargets.set(id, scope); this.pendingTargets.add(id); });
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
  async stage(isCurrent: () => boolean = () => true) {
    releaseDetachedNativeListeners();
    // Capture this staging batch before awaiting user callbacks; later batches may stage concurrently.
    const targets = [...this.pendingTargets];
    const owners = [...this.pendingOwners].map(id => [id, this.owners.get(id)!] as const);
    const events = [...this.events.entries()];
    const states = [...this.states.entries()];
    for (const id of targets) this.pendingTargets.delete(id);
    for (const [id] of owners) this.pendingOwners.delete(id);
    for (const id of targets) {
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
      if (!isCurrent()) return this;
      this.events.delete(id);
      const E = getElementById(id);
      if (!E) {
        continue;
      }

      const token = {}; this.tokens.set(id, token);
      const owned = () => isCurrent() && this.tokens.get(id) === token && getElementById(id) === E;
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
                keyInMapArray<(() => void)[]>(id, this.resetST).push(
                  await st.call(handler, `${id}_state${ctr}`)(id),
                );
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
      if (!isCurrent()) return this;
      this.states.delete(id);
      if (!getElementById(id)) continue;

      const token = this.tokens.get(id) ?? {}; this.tokens.set(id, token);
      for (const f of v) {
        const stop = await f(id);
        if (!isCurrent() || this.tokens.get(id) !== token) { stop(); return this; }
        keyInMapArray<(() => void)[]>(id, this.resetST).push(stop);
      }
    }

    for (const [id, activate] of owners) {
      if (!isCurrent()) return this;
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
      if (this.scopedTargets.delete(st)) unregisterScopedElement(st);
      this.tokens.delete(st);
      this.events.delete(st); this.states.delete(st);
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
        try {
          await this.push(oz).stage(isCurrent);
        } catch (primaryError) {
          const rollbackErrors: unknown[] = [];
          try { this.reset(zk); } catch (error) { rollbackErrors.push(error); }
          try {
            const owners = new Set(ownerKeys);
            this.resetOwners(id => owners.has(id));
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

export const Wizard = new OZ();
