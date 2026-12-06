import { local } from '../../src/yvee/platform/storage';

// This is application code: choose your own key, session store and endpoint.
export interface SessionSnapshot { identity: string | null; revision: number }
export interface SessionStore {
  snapshot(): SessionSnapshot;
  subscribe(listener: () => void): () => void;
  clear(): void; // Must update the store synchronously, including its revision.
}
export type CheckResult = 'valid' | 'invalid' | 'unavailable';
export function publishSessionChange(key: string, token: string) {
  try { local.set(key, token); } catch { /* Focus/visibility can still refresh. */ }
}
export function mountSessionReconciliation(options: {
  enabled: boolean;
  key: string;
  store: SessionStore;
  check(identity: string, signal: AbortSignal): Promise<CheckResult>;
  onInvalid?(): void;
}) {
  if (!options.enabled || typeof window === 'undefined' || typeof document === 'undefined') return () => {};
  let active = true;
  let generation = 0;
  let pending: AbortController | undefined;
  let clearedRevision: number | undefined;
  const run = () => {
    if (!active || pending) return;
    const snapshot = options.store.snapshot();
    if (snapshot.identity === null) return;
    const ownGeneration = generation;
    const controller = new AbortController();
    pending = controller;
    void Promise.resolve().then(() => {
      if (!active || pending !== controller || controller.signal.aborted || generation !== ownGeneration) return 'unavailable' as const;
      return options.check(snapshot.identity!, controller.signal);
    }).then(result => {
      const current = options.store.snapshot();
      if (!active || controller.signal.aborted || generation !== ownGeneration || current.revision !== snapshot.revision || current.identity !== snapshot.identity) return;
      if (result === 'invalid' && clearedRevision !== snapshot.revision) {
        clearedRevision = snapshot.revision;
        options.store.clear();
        options.onInvalid?.();
      }
    }).catch(() => { /* Transport errors leave the session intact. */ }).finally(() => {
      if (pending !== controller) return;
      pending = undefined;
    });
  };
  const refresh = () => run();
  const visibility = () => { if (document.visibilityState === 'visible') refresh(); };
  const remote = () => {
    generation++;
    const previous = pending;
    pending = undefined;
    previous?.abort();
    run();
  };
  const unsubscribe = options.store.subscribe(() => {
    generation++;
    const previous = pending;
    pending = undefined;
    previous?.abort();
  });
  let unwatch = () => {};
  try { unwatch = local.watch(options.key, remote); } catch { /* Storage may be blocked. */ }
  window.addEventListener('focus', refresh);
  document.addEventListener('visibilitychange', visibility);
  return () => {
    active = false; generation++; pending?.abort(); pending = undefined;
    unwatch(); unsubscribe(); window.removeEventListener('focus', refresh);
    document.removeEventListener('visibilitychange', visibility);
  };
}
