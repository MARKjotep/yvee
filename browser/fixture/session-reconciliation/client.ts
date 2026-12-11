import { mountSessionReconciliation, publishSessionChange } from '../../../examples/session-reconciliation';
const params = new URLSearchParams(location.search);
// Tests dispatch their own focus and visibility signals. Browser tab activation can
// otherwise trigger reconciliation before the scenario has configured its transport.
// Filter only trusted browser-generated activation events; synthetic test events and
// real storage events still reach the application listeners unchanged.
const suppressNativeActivation = (event: Event) => { if (event.isTrusted) event.stopImmediatePropagation(); };
window.addEventListener('focus', suppressNativeActivation, true);
document.addEventListener('visibilitychange', suppressNativeActivation, true);

if (params.has('blocked')) Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('Blocked', 'SecurityError'); } });
let identity: string | null = params.has('null') ? null : 'alice';
let revision = 0;
let clears = 0;
let checks = 0;
let outcome: 'valid' | 'invalid' | 'unavailable' = 'valid';
let delayed = false;
let release: (() => void) | undefined;
const listeners = new Set<() => void>();
const replace = (value: string | null) => { identity = value; revision++; listeners.forEach(listener => listener()); };
const store = { snapshot: () => ({ identity, revision }), subscribe: (listener: () => void) => { listeners.add(listener); return () => listeners.delete(listener); }, clear: () => { clears++; replace(null); } };
const dispose = mountSessionReconciliation({ enabled: !params.has('disabled'), key: 'fixture-session-change', store, check: async (checkedIdentity) => {
  checks++;
  const result = outcome;
  if (delayed) await new Promise<void>(resolve => { release = resolve; });
  const query = new URLSearchParams({ outcome: result, identity: checkedIdentity });
  if (params.has("scenario")) query.set("scenario", params.get("scenario")!);
  const response = await fetch(`/session-reconciliation/check?${query}`, { cache: "no-store" });
  return await response.json() as typeof outcome;
} });
Object.assign(window, { fixture: { serverChange: async (value: string | null) => {
  const query = new URLSearchParams({ scenario: params.get("scenario") ?? "default", identity: value ?? "" });
  await fetch(`/session-reconciliation/change?${query}`, { method: "POST" });
  replace(value); publishSessionChange("fixture-session-change", crypto.randomUUID());
}, state: () => ({ identity, revision, clears, checks }), replace, outcome: (value: typeof outcome) => { outcome = value; }, delay: (value: boolean) => { delayed = value; }, release: () => release?.(), publish: () => publishSessionChange('fixture-session-change', crypto.randomUUID()), dispose } });
