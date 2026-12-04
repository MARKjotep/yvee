import type { Page } from "../../pages/page";
import type { YveeURL } from "../../routing/path";

/** Internal boundary emitted after a mount or route body/head pair is finalized. */
export interface RouteFinalization {
  appId: string;
  url: YveeURL;
  page: Page | undefined;
  status: number | undefined;
  initial: boolean;
}

type Listener = (finalization: RouteFinalization) => void;
const listeners = new Set<Listener>();

/** Subscribe to finalized route pairs. This is an internal runtime seam. */
export function onRouteFinalized(listener: Listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function publishRouteFinalized(finalization: RouteFinalization) {
  const errors: unknown[] = [];
  for (const listener of [...listeners]) {
    try { listener(finalization); } catch (error) { errors.push(error); }
  }
  return errors;
}
