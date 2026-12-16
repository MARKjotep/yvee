import { urlKey, type YveeURL } from "../../routing/path";
import type { ScrollPosition } from "./types";

interface HistoryOptions {
  id: string;
  enabled: boolean;
  currentURL(): YveeURL | undefined;
}

// Private feature probe: the Navigation API is not in every supported DOM lib.
type NativeEntry = { key: string; id: string; sameDocument: boolean };
type NativeNavigation = {
  currentEntry: NativeEntry | null;
  entries(): NativeEntry[];
  traverseTo(key: string): { committed?: Promise<unknown>; finished?: Promise<unknown> };
};

type BrowserEntry = {
  address: string;
  marker: string | undefined;
  chain: string | undefined;
  index: number | undefined;
  native: NativeEntry | null | undefined;
};

export type HistoryTraversal = { from: BrowserEntry | undefined; to: BrowserEntry };

type Restoration = {
  expected: BrowserEntry;
  timer: ReturnType<typeof setTimeout>;
  queued?: () => void;
};

const restorationTimeout = 1000;

/** Owns browser entry identity and the bounded scroll-position cache. */
export class RouteHistory {
  private displayedEntry: string | undefined;
  // Unlike the scroll key, this remains owned by the visible page during pop.
  private displayedBrowserEntry: BrowserEntry | undefined;
  private restoration: Restoration | undefined;
  private nextEntryId = 0;
  private readonly scrollPositions = new Map<string, ScrollPosition>();

  constructor(private readonly options: HistoryOptions) {}

  pop(url: YveeURL, state: unknown) {
    // History already moved; capture scroll against the entry still displayed.
    this.captureDisplayedScroll();
    const key = urlKey(url);
    const scroll = this.scrollPositions.get(this.entryKey(state) ?? "")
      ?? getScrollPosition(state) ?? this.scrollPositions.get(key);
    if (scroll) this.rememberScroll(key, scroll);
    return scroll;
  }

  initialize(url: YveeURL) {
    this.trackDisplayedEntry();
    this.rememberScroll(urlKey(url), getScrollPosition(history.state) ?? getCurrentScroll());
  }

  getScroll(key: string) { return this.scrollPositions.get(key); }
  beginTransition() { this.displayedEntry = undefined; }
  reset() {
    this.displayedEntry = undefined;
    this.displayedBrowserEntry = undefined;
    if (this.restoration) clearTimeout(this.restoration.timer);
    this.restoration = undefined;
    this.scrollPositions.clear();
  }

  traversal(state: unknown): HistoryTraversal {
    return { from: this.displayedBrowserEntry, to: this.browserEntry(state) };
  }

  /** Preserve the destination slot. Never infer direction from a URL or an opaque state. */
  restoreTraversal(traversal: HistoryTraversal, displayed: YveeURL) {
    const { from, to } = traversal;
    if (!this.options.enabled || location.protocol === "file:" || !from ||
        addressKey(from.address) !== urlKey(displayed) ||
        !this.sameEntry(to, this.browserEntry(history.state))) return;

    const native = nativeNavigation();
    const original = from.native;
    const nativeTarget = original && typeof native?.traverseTo === "function" && native.entries().find(entry =>
      entry.key === original.key && entry.id === original.id && entry.sameDocument);
    const delta = from.chain !== undefined && from.chain === to.chain &&
      from.index !== undefined && to.index !== undefined ? from.index - to.index : 0;
    if (!nativeTarget && !delta) return;

    if (this.restoration) this.finishRestoration(this.restoration, false);
    const restoration = { expected: from, timer: setTimeout(() => this.finishRestoration(restoration, true), restorationTimeout) };
    this.restoration = restoration;
    try {
      if (nativeTarget && native) {
        const movement = native.traverseTo(nativeTarget.key);
        const failed = () => this.finishRestoration(restoration, true);
        void movement.committed?.catch(failed);
        void movement.finished?.catch(failed);
      } else history.go(delta);
    } catch { this.finishRestoration(restoration, true); }
  }

  deferDuringRestoration(intent: () => void) {
    if (!this.restoration) return false;
    this.restoration.queued = intent;
    return true;
  }

  /** Treat only the exact expected entry as the internal compensating pop. */
  consumeRestoration(state: unknown) {
    const restoration = this.restoration;
    if (!restoration) return false;
    const matches = this.sameEntry(restoration.expected, this.browserEntry(state));
    this.finishRestoration(restoration, matches);
    if (!matches) return false;
    this.trackDisplayedEntry();
    this.rememberCurrentScroll();
    return true;
  }

  private finishRestoration(restoration: Restoration, replay: boolean) {
    if (this.restoration !== restoration) return;
    this.restoration = undefined;
    clearTimeout(restoration.timer);
    if (replay && restoration.queued) queueMicrotask(restoration.queued);
  }

  restoreAddress(url: YveeURL) {
    if (this.options.enabled && location.protocol !== "file:") {
      history.replaceState({ ...asRecord(history.state), path: urlKey(url) }, "", historyAddress(url));
    }
  }

  write(
    url: YveeURL,
    state?: Record<string, unknown>,
    replace = false,
    savedScroll?: { x: number; y: number },
  ) {
    if (!this.options.enabled || location.protocol === "file:") return;
    const method = replace ? "replaceState" : "pushState";
    const scroll = savedScroll ?? (replace ? getCurrentScroll() : { x: 0, y: 0 });
    history[method]({ ...state, path: urlKey(url), scroll, ...this.entryFields(this.newEntryKey(), replace) }, "", historyAddress(url));
  }

  /** Prepare a single history write whose return confirms the entry and URL. */
  prepareAcceptance(url: YveeURL, state?: Record<string, unknown>, replace = false, savedScroll?: ScrollPosition) {
    if (!this.options.enabled || location.protocol === "file:") throw new Error("History acceptance requires browser history.");
    const address = historyAddress(url);
    const expectedURL = new URL(address, location.href).href;
    const marker = this.newEntryKey();
    const scroll = savedScroll ?? (replace ? getCurrentScroll() : { x: 0, y: 0 });
    const entry = { ...state, path: urlKey(url), scroll, ...this.entryFields(marker, replace) };
    let used = false;
    return () => {
      if (used) throw new Error("History acceptance is single use.");
      used = true;
      history[replace ? "replaceState" : "pushState"](entry, "", address);
      if (this.entryKey(history.state) !== marker || location.href !== expectedURL) {
        throw new Error("History write was not accepted.");
      }
      this.displayedEntry = marker;
      this.displayedBrowserEntry = this.browserEntry(history.state);
    };
  }

  private newEntryKey() {
    return `yv:${this.options.id}:${Date.now()}:${++this.nextEntryId}`;
  }

  private entryKey(state: unknown) {
    if (state && typeof state === "object" && "yveeScrollEntry" in state &&
        typeof state.yveeScrollEntry === "string") return state.yveeScrollEntry;
    return undefined;
  }

  private entryFields(marker: string, replace: boolean) {
    const current = this.browserEntry(history.state);
    return {
      yveeScrollEntry: marker,
      yveeHistoryChain: current.chain ?? marker,
      yveeHistoryIndex: current.index === undefined ? 0 : current.index + (replace ? 0 : 1),
    };
  }

  private browserEntry(state: unknown): BrowserEntry {
    const value = asRecord(state);
    const marker = this.entryKey(state);
    const owned = marker?.startsWith(`yv:${this.options.id}:`) &&
      typeof value.yveeHistoryChain === "string" && value.yveeHistoryChain.startsWith(`yv:${this.options.id}:`) &&
      typeof value.yveeHistoryIndex === "number" && Number.isSafeInteger(value.yveeHistoryIndex) && value.yveeHistoryIndex >= 0;
    return {
      address: location.href,
      marker,
      chain: owned ? value.yveeHistoryChain as string : undefined,
      index: owned ? value.yveeHistoryIndex as number : undefined,
      native: nativeNavigation()?.currentEntry,
    };
  }

  private sameEntry(a: BrowserEntry, b: BrowserEntry) {
    if (a.address !== b.address) return false;
    if (a.native && b.native && a.native.key !== b.native.key) return false;
    return a.marker !== undefined ? a.marker === b.marker : Boolean(a.native && a.native.id === b.native?.id);
  }

  trackDisplayedEntry() {
    const usesHistory = this.options.enabled && location.protocol !== "file:";
    const display = this.options.currentURL();
    const state = usesHistory ? history.state : undefined;
    const existing = this.entryKey(state);
    const aligned = !usesHistory || !display || addressKey(location.href) === urlKey(display);
    // A scheduled scroll task can run after the address alone has moved. An
    // owned state naming this view can still identify its cached offset.
    if (!aligned && asRecord(state).path !== urlKey(display!)) return;
    this.displayedEntry = existing ?? this.newEntryKey();
    if (!usesHistory || !aligned) return;
    if (!existing || this.browserEntry(history.state).index === undefined) {
      history.replaceState({ ...history.state, ...this.entryFields(this.displayedEntry, true) }, "");
    }
    this.displayedBrowserEntry = this.browserEntry(history.state);
  }

  private captureDisplayedScroll() {
    const currentURL = this.options.currentURL();
    if (!currentURL || !this.displayedEntry) return;
    const position = getCurrentScroll();
    this.rememberScroll(this.displayedEntry, position);
    this.rememberScroll(urlKey(currentURL), position);
    this.displayedEntry = undefined;
    return position;
  }

  saveCurrentScroll() {
    const scroll = this.captureDisplayedScroll();
    if (!scroll || !this.options.enabled || location.protocol === "file:") return;
    history.replaceState({ ...history.state, path: urlKey(this.options.currentURL()!), scroll }, "");
  }

  /** Cache outgoing scroll without changing the current browser entry. */
  rememberCurrentScroll() {
    const url = this.options.currentURL();
    if (!url || !this.displayedEntry) return;
    const scroll = getCurrentScroll();
    this.rememberScroll(this.displayedEntry, scroll);
    this.rememberScroll(urlKey(url), scroll);
  }

  private rememberScroll(key: string, position: ScrollPosition) {
    this.scrollPositions.delete(key);
    this.scrollPositions.set(key, position);
    if (this.scrollPositions.size > 100) {
      const oldest = this.scrollPositions.keys().next().value;
      if (oldest) this.scrollPositions.delete(oldest);
    }
  }

  replaceAddressIfNeeded(url: YveeURL) {
    if (!this.options.enabled || location.protocol === "file:") return;
    if (urlKey(url) === `${location.pathname}${location.search}${location.hash}`) return;
    history.replaceState(history.state, "", historyAddress(url));
  }
}

function nativeNavigation() {
  return (window as Window & { navigation?: NativeNavigation }).navigation;
}

function addressKey(href: string) {
  const { pathname, search, hash } = new URL(href);
  return pathname + search + hash;
}

function historyAddress(url: YveeURL) {
  if (!url.path.startsWith("//")) return urlKey(url);
  const address = new URL(location.href);
  address.pathname = url.path;
  address.search = url.search;
  address.hash = url.hash;
  return address.href;
}

function getCurrentScroll() {
  return { x: window.scrollX, y: window.scrollY };
}

function getScrollPosition(state: unknown): { x: number; y: number } | undefined {
  if (!state || typeof state !== 'object' || !('scroll' in state)) return undefined;
  const scroll = state.scroll;
  if (!scroll || typeof scroll !== 'object' || !('x' in scroll) || !('y' in scroll)) return undefined;
  if (typeof scroll.x !== 'number' || typeof scroll.y !== 'number') return undefined;
  return { x: scroll.x, y: scroll.y };
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? value as Record<string, unknown> : {};
}
