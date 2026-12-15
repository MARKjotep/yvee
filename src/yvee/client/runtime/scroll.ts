import { decodeHash, urlKey, type YveeURL } from "../../routing/path";
import type { RouteHistory } from "./history";
import type { ScrollPosition } from "./types";

/** The route view moves scroll with its provisional body/head and rolls it back with them. */
export interface RouteScrollCutover {
  capture(): void;
  apply(): void;
  rollback(): void;
  complete(): void;
}

const RETRY_WINDOW_MS = 600;
const scrollKeys = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "PageUp", "PageDown", "Home", "End", " "]);
const viewport = (): ScrollPosition => ({ x: window.scrollX, y: window.scrollY });
const samePosition = (a: ScrollPosition, b: ScrollPosition) => Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1;

export class RouteScroll {
  constructor(private readonly options: { history: RouteHistory; isCurrent(revision: number): boolean }) {}

  prepareCutover(options: {
    url: YveeURL;
    position: ScrollPosition | undefined;
    useAnchor: boolean;
    rememberOutgoing: boolean;
    isCurrent(): boolean;
    onLateAnchor?(): void;
  }): RouteScrollCutover {
    const { url, useAnchor } = options;
    const destination = options.position ?? this.options.history.getScroll(urlKey(url)) ?? { x: 0, y: 0 };
    const anchorId = useAnchor && url.hash ? decodeHash(url.hash) : undefined;
    let outgoing: ScrollPosition | undefined;
    let attempted: ScrollPosition | undefined;
    let pending = false;
    let interrupted = false;
    let release: (() => void) | undefined;
    const stop = () => { release?.(); release = undefined; };
    const interrupt = () => { interrupted = true; stop(); };
    const keyboard = (event: KeyboardEvent) => { if (scrollKeys.has(event.key)) interrupt(); };
    const listen = () => {
      if (typeof window.addEventListener !== "function") return;
      const controls = ["wheel", "touchmove", "pointerdown"] as const;
      controls.forEach(type => window.addEventListener(type, interrupt, { capture: true, passive: true }));
      window.addEventListener("keydown", keyboard, true);
      const timeout = setTimeout(interrupt, RETRY_WINDOW_MS);
      release = () => {
        clearTimeout(timeout);
        controls.forEach(type => window.removeEventListener(type, interrupt, true));
        window.removeEventListener("keydown", keyboard, true);
      };
    };
    const tryTarget = () => {
      const anchor = anchorId === undefined || typeof document === "undefined" ? null : document.getElementById(anchorId);
      if (anchor && (anchor.getClientRects?.().length ?? 1)) {
        anchor.scrollIntoView({ behavior: "instant", block: "start", inline: "nearest" });
        attempted = viewport();
        pending = false;
        return true;
      }
      // A short provisional view may clamp a saved position. Finish now when
      // possible; otherwise retry only if the user has not taken over scroll.
      jump(destination);
      attempted = viewport();
      pending = anchorId !== undefined || !samePosition(attempted, destination);
      return false;
    };
    const retry = () => {
      if (interrupted || !pending || !attempted || !options.isCurrent() || !samePosition(viewport(), attempted)) { stop(); return; }
      const foundAnchor = tryTarget();
      if (foundAnchor) options.onLateAnchor?.();
      if (pending && release) requestAnimationFrame(retry);
      else stop();
    };
    return {
      capture: () => {
        outgoing = viewport();
        if (options.rememberOutgoing) this.options.history.rememberCurrentScroll();
      },
      apply: () => {
        tryTarget();
        if (pending) listen();
      },
      rollback: () => {
        interrupt();
        if (outgoing) jump(outgoing);
      },
      complete: () => {
        if (!options.isCurrent()) { stop(); return; }
        this.options.history.trackDisplayedEntry();
        if (pending && release) retry();
        else stop();
      },
    };
  }

  async restoreScroll(
    position: ScrollPosition | undefined,
    revision: number,
    url: YveeURL,
  ) {
    const restored = position ?? this.options.history.getScroll(urlKey(url));
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => {
      if (this.options.isCurrent(revision)) {
        routeScroll(() => {
          if (restored) window.scrollTo(restored.x, restored.y);
          else window.scrollTo(0, 0);
        });
        this.options.history.trackDisplayedEntry();
      }
      resolve();
    })));
  }

  async scrollToRoute(url: YveeURL, revision: number) {
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    if (!this.options.isCurrent(revision)) return;
    if (url.hash) {
      const hash = decodeHash(url.hash);
      const anchor = hash === undefined ? null : document.getElementById(hash);
      if (anchor) {
        routeScroll(() => anchor.scrollIntoView());
        this.options.history.trackDisplayedEntry();
        return;
      }
    }
    await this.restoreScroll(undefined, revision, url);
  }
}

function jump({ x, y }: ScrollPosition) {
  // Full body changes must use the new viewport before it can paint. Hash-only
  // navigation on an already displayed route keeps its existing behavior.
  if (typeof document !== "undefined" && document.scrollingElement) window.scrollTo({ left: x, top: y, behavior: "instant" });
  else window.scrollTo(x, y);
}

function routeScroll(scroll: () => void) {
  if (!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
    scroll();
    return;
  }
  const root = document.documentElement;
  const previous = root.style.scrollBehavior;
  root.style.scrollBehavior = "auto";
  try { scroll(); }
  finally { root.style.scrollBehavior = previous; }
}
