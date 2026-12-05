import type { RegionCache, RegionLoader, RegionModule, Page } from "../pages/page";
import { normalizeHeadValue, type HeadConfig } from "../rendering/head/config";
import { resolveHeadAssets } from "../rendering/head/asset";
import { regionLevelIds } from "../routing/region-tree";
import type { YveeURL } from "../routing/path";
import { assignStateForRouteCommit } from "@/core/state/stateful.core";

const regionPreparationTails = new WeakMap<Page, Promise<void>>();

/** Wait until the current legacy factory lease on this Page has restored its committed fields. */
export async function waitForRegionPreparation(page: Page) {
  await regionPreparationTails.get(page);
}

/** Run a legacy region factory against incoming fields with an exclusive Page lease. */
export async function withRegionPreparation<T>(
  page: Page,
  candidate: { region: string; data: Record<string, unknown>; resources: import("@/core/disposal.core").DisposalScope },
  isCurrent: () => boolean,
  prepare: () => T | Promise<T>,
): Promise<T> {
  if (!isCurrent()) throw new Error("Region preparation was superseded.");
  const previousTail = regionPreparationTails.get(page) ?? Promise.resolve();
  let release!: () => void;
  const lease = new Promise<void>(resolve => { release = resolve; });
  const tail = previousTail.then(() => lease);
  regionPreparationTails.set(page, tail);
  await previousTail;
  if (!isCurrent()) {
    release();
    if (regionPreparationTails.get(page) === tail) regionPreparationTails.delete(page);
    throw new Error("Region preparation was superseded.");
  }
  const previousData = page.data;
  const previousRegion = page.region.value;
  const previousResources = page.regionResources;
  page.data = candidate.data;
  page.regionResources = candidate.resources;
  assignStateForRouteCommit(page.region as never, candidate.region as never);
  try {
    return await prepare();
  } finally {
    page.data = previousData;
    page.regionResources = previousResources;
    assignStateForRouteCommit(page.region as never, previousRegion as never);
    release();
    if (regionPreparationTails.get(page) === tail) regionPreparationTails.delete(page);
  }
}

type RegionPage = Page & {
  regions: Record<string, RegionLoader>;
  regionParam: string;
};

/**
 * Outcome of resolving a URL's region selector. `unknown` is set when the URL
 * named a region the page does not declare; `id` is then the fallback region,
 * if the page has one.
 */
export type RegionResolution =
  | { id: string; unknown?: undefined }
  | { unknown: string; id?: string };

const moduleCache = new WeakMap<Page, Map<string, Promise<RegionModule>>>();

/** Experimental bounds for explicit region stylesheet preloading. */
export interface PreloadRegionOptions {
  /** Stop awaiting work and skip stylesheet hints that have not started. */
  signal?: AbortSignal;
  /** Maximum stylesheet hints for this call (default 8, hard maximum 16). */
  maxStyles?: number;
}

const DEFAULT_PRELOAD_STYLES = 8;
const MAX_PRELOAD_STYLES = 16;
const stylesheetHints = new WeakMap<Document, Map<string, Promise<void>>>();

/** True when the page declares both a region parameter and at least one region. */
export function hasRegions(page: Page | undefined): page is RegionPage {
  return Boolean(page?.regions && Object.keys(page.regions).length && page.regionParam);
}

export function defaultRegionId(page: Page): string | undefined {
  if (!page.regions) return undefined;
  if (page.defaultRegion && page.regions[page.defaultRegion]) {
    return page.defaultRegion;
  }
  return Object.keys(page.regions)[0];
}

/**
 * Resolve the region requested by `url`, keeping unknown ids distinguishable
 * from a plain default fallback so strict pages can reject them.
 */
export function resolveRegionId(page: Page, url: YveeURL): RegionResolution | undefined {
  if (!page.regions || !page.regionParam) return undefined;
  const requested = url.params.get(page.regionParam);
  if (requested && page.regions[requested]) return { id: requested };
  if (requested) {
    const fallback = defaultRegionId(page);
    return fallback === undefined ? { unknown: requested } : { unknown: requested, id: fallback };
  }
  const id = defaultRegionId(page);
  return id === undefined ? undefined : { id };
}

/**
 * Region id requested by `url`, or the page default when the parameter is
 * missing or names a region that is not configured.
 */
export function regionIdFor(page: Page, url: YveeURL): string | undefined {
  return resolveRegionId(page, url)?.id;
}

/** Import one region module at most once per page. */
export function regionModule(page: Page, id: string): Promise<RegionModule> {
  const loader = page.regions?.[id];
  if (!loader) return Promise.reject(new Error(`Unknown Yvee region: ${id}`));
  let cache = moduleCache.get(page);
  if (!cache) {
    cache = new Map();
    moduleCache.set(page, cache);
  }
  let entry = cache.get(id);
  if (!entry) {
    let pending: Promise<RegionModule>;
    pending = Promise.resolve().then(loader).catch(error => {
      // Only remove this attempt. A later retry may already have installed a
      // new promise for the same page/region by the time this one rejects.
      if (cache!.get(id) === pending) cache!.delete(id);
      throw error;
    });
    entry = pending;
    cache.set(id, entry);
  }
  return entry;
}

function abortError(): Error {
  if (typeof DOMException !== "undefined") return new DOMException("Region preload was aborted", "AbortError");
  const error = new Error("Region preload was aborted");
  error.name = "AbortError";
  return error;
}

function checkAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw abortError();
}

function awaitWithAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  checkAborted(signal);
  if (!signal) return promise;
  return new Promise<T>((resolve, reject) => {
    const abort = () => {
      signal.removeEventListener("abort", abort);
      reject(abortError());
    };
    signal.addEventListener("abort", abort, { once: true });
    promise.then(
      value => { signal.removeEventListener("abort", abort); resolve(value); },
      error => { signal.removeEventListener("abort", abort); reject(error); },
    );
    if (signal.aborted) abort();
  });
}

interface StaticStylesheet {
  href: string;
  integrity?: string;
  crossorigin?: string;
  referrerpolicy?: string;
  nonce?: string;
}

/** Collect only literal stylesheet URLs; function head values and DOM head nodes stay untouched. */
function staticRegionStyles(module: RegionModule): StaticStylesheet[] {
  const head = module.head;
  if (!head || typeof head !== "object") return [];
  const config = resolveHeadAssets(head as HeadConfig);
  const styles: StaticStylesheet[] = [];
  for (const href of [config.css].flatMap(value => value === undefined ? [] : Array.isArray(value) ? value : [value])) {
    if (typeof href === "string" && href.trim()) styles.push({ href });
  }
  for (const item of config.link ?? []) {
    if (typeof item.href !== "string" || !item.href.trim()) continue;
    const rel = typeof item.rel === "string" ? item.rel.toLowerCase().split(/\s+/) : [];
    if (!rel.includes("stylesheet")) continue;
    styles.push({
      href: item.href,
      ...(typeof item.integrity === "string" ? { integrity: item.integrity } : {}),
      ...(typeof item.crossorigin === "string" ? { crossorigin: item.crossorigin } : {}),
      ...(typeof item.referrerpolicy === "string" ? { referrerpolicy: item.referrerpolicy } : {}),
      ...(typeof item.nonce === "string" ? { nonce: item.nonce } : {}),
    });
  }
  return styles;
}

function stylesheetHint(document: Document, stylesheet: StaticStylesheet): Promise<void> {
  let hints = stylesheetHints.get(document);
  if (!hints) {
    hints = new Map();
    stylesheetHints.set(document, hints);
  }
  const href = new URL(stylesheet.href, document.baseURI).href;
  const attributes = [stylesheet.integrity, stylesheet.crossorigin, stylesheet.referrerpolicy, stylesheet.nonce];
  const key = JSON.stringify([href, ...attributes]);
  const existing = hints.get(key);
  if (existing) return existing;

  const link = document.createElement("link");
  link.rel = "preload";
  link.as = "style";
  link.href = href;
  if (stylesheet.integrity) link.integrity = stylesheet.integrity;
  if (stylesheet.crossorigin !== undefined) link.crossOrigin = stylesheet.crossorigin;
  if (stylesheet.referrerpolicy) link.referrerPolicy = stylesheet.referrerpolicy;
  if (stylesheet.nonce) link.nonce = stylesheet.nonce;
  const pending = new Promise<void>((resolve, reject) => {
    link.addEventListener("load", () => resolve(), { once: true });
    link.addEventListener("error", () => {
      link.remove();
      reject(new Error(`Failed to preload region stylesheet: ${href}`));
    }, { once: true });
    document.head.append(link);
  }).catch(error => {
    if (hints!.get(key) === pending) hints!.delete(key);
    throw error;
  });
  hints.set(key, pending);
  return pending;
}

/**
 * Explicitly load one configured region module and a bounded set of its static
 * stylesheet URLs. This does not render the region or run its function head,
 * data, scripts, or DOM; browser `import()` transfer itself cannot be aborted.
 * @experimental
 */
export async function preloadRegion(page: Page, id: string, options: PreloadRegionOptions = {}): Promise<void> {
  const loader = page.regions?.[id];
  if (!loader) throw new Error(`Cannot preload unknown Yvee region "${id}"; check that id in Page.regions.`);
  checkAborted(options.signal);

  let module: RegionModule;
  try {
    module = await awaitWithAbort(regionModule(page, id), options.signal);
  } catch (error) {
    if ((error as { name?: unknown } | null)?.name === "AbortError") throw error;
    throw new Error(`Failed to preload Yvee region "${id}"; check its lazy module and retry.`, { cause: error });
  }

  const document = typeof globalThis.document === "undefined" ? undefined : globalThis.document;
  if (!document) return;
  const requestedLimit = options.maxStyles ?? DEFAULT_PRELOAD_STYLES;
  const limit = Number.isFinite(requestedLimit)
    ? Math.max(0, Math.min(MAX_PRELOAD_STYLES, Math.floor(requestedLimit)))
    : DEFAULT_PRELOAD_STYLES;
  const styles = staticRegionStyles(module);
  const seen = new Set<string>();
  let started = 0;
  for (const style of styles) {
    checkAborted(options.signal);
    const href = new URL(style.href, document.baseURI).href;
    const key = JSON.stringify([href, style.integrity, style.crossorigin, style.referrerpolicy, style.nonce]);
    if (seen.has(key)) continue;
    seen.add(key);
    if (started >= limit) break;
    started++;
    try {
      await awaitWithAbort(stylesheetHint(document, style), options.signal);
    } catch (error) {
      if ((error as { name?: unknown } | null)?.name === "AbortError") throw error;
      throw new Error(`Failed to preload styles for Yvee region "${id}".`, { cause: error });
    }
  }
}

/**
 * Head contributed by one loaded region module. Region heads follow the same
 * `head` contract as body modules: a value or a function of the page.
 */
export async function regionHead(page: Page, module: RegionModule): Promise<HeadConfig | undefined> {
  const head = module.head;
  if (head === undefined) return undefined;
  const value = typeof head === "function" ? await head({ page }) : await head;
  if (value === undefined || value === null) return undefined;
  return normalizeHeadValue(value);
}

/** Resolve the view output for a region using the page's current data and state. */
export async function renderRegion(page: Page, id: string): Promise<unknown> {
  const module = await regionModule(page, id);
  return await module.default({ page, cache: regionCache(page, id) });
}

/** Region values retained per page; entries die with the page instance. */
const keepAliveMemory = new WeakMap<Page, Map<string, unknown>>();
/** Region entries retained when `Page.keepAlive` is `true`. */
const DEFAULT_KEEP_ALIVE = 5;

/** A cache that never retains anything, used by pages without `keepAlive`. */
const noCache: RegionCache = {
  get: () => undefined,
  set: () => {},
};

/**
 * Number of regions retained for `page`, or `0` when keep-state is off. A
 * non-positive or non-finite explicit bound disables retention.
 */
function keepAliveBound(page: Page): number {
  const value = page.keepAlive;
  if (value === undefined) return 0;
  const bound = value === true ? DEFAULT_KEEP_ALIVE : value;
  return Number.isFinite(bound) && bound > 0 ? Math.floor(bound) : 0;
}

/**
 * Retained-state store for one region of `page`. Pages without `keepAlive`
 * receive a shared no-op cache so region modules can always read `cache`; the
 * bound (`true` = five regions) evicts the oldest-inserted entry.
 */
export function regionCache(page: Page, region: string): RegionCache {
  const bound = keepAliveBound(page);
  if (!bound) return noCache;
  let entries = keepAliveMemory.get(page);
  if (!entries) {
    entries = new Map();
    keepAliveMemory.set(page, entries);
  }
  const store = entries;
  return {
    get: () => store.get(region),
    set: (value: unknown) => {
      // Re-inserting moves the region to the newest position.
      store.delete(region);
      store.set(region, value);
      while (store.size > bound) {
        const oldest = store.keys().next();
        if (oldest.done) break;
        store.delete(oldest.value);
      }
    },
  };
}

/**
 * Drop every retained region value of a disposed page. The store is keyed by
 * the page, so this only matters when the page object outlives its activation
 * (tests and repeated loads); no value can leak to another page either way.
 * @internal
 */
export function clearRegionCache(page: Page) {
  keepAliveMemory.delete(page);
}

/** Scroll offset remembered for one tracked region container. */
export interface RegionScrollPosition {
  /** Vertical scroll offset in pixels. */
  top: number;
  /** Horizontal scroll offset in pixels. */
  left: number;
}

/** Elements that expose the scroll offsets the runtime reads and writes. */
interface ScrollContainer {
  getAttribute(name: string): string | null;
  scrollTop: number;
  scrollLeft: number;
}

/**
 * Region-local scroll positions, keyed per page and region. The map dies with
 * the page instance; positions never cross documents or tabs.
 */
const scrollMemory = new WeakMap<Page, Map<string, Map<string, RegionScrollPosition>>>();

function scrollContainers(root: ParentNode | undefined): ScrollContainer[] {
  if (!root || typeof root.querySelectorAll !== "function") return [];
  try {
    return Array.from(root.querySelectorAll<HTMLElement>("[data-scroll-key]"));
  } catch {
    return [];
  }
}

function scrollKey(container: ScrollContainer): string | undefined {
  const key = typeof container.getAttribute === "function"
    ? container.getAttribute("data-scroll-key")
    : null;
  return key ? key : undefined;
}

/**
 * Capture the offsets of every `data-scroll-key` container in the outgoing
 * region. Call while the old region DOM is still mounted.
 */
export function captureRegionScroll(
  page: Page,
  region: string,
  root: ParentNode | undefined = defaultScrollRoot(),
): void {
  const containers = scrollContainers(root);
  if (!containers.length) return;
  let regions = scrollMemory.get(page);
  if (!regions) {
    regions = new Map();
    scrollMemory.set(page, regions);
  }
  let entry = regions.get(region);
  if (!entry) {
    entry = new Map();
    regions.set(region, entry);
  }
  for (const container of containers) {
    const key = scrollKey(container);
    if (!key) continue;
    entry.set(key, { top: container.scrollTop, left: container.scrollLeft });
  }
}

/**
 * Restore captured offsets for the incoming region. Containers without a
 * stored entry keep their natural position. Returns `true` when at least one
 * container was restored.
 */
export function restoreRegionScroll(
  page: Page,
  region: string,
  root: ParentNode | undefined = defaultScrollRoot(),
): boolean {
  const stored = scrollMemory.get(page)?.get(region);
  if (!stored || stored.size === 0) return false;
  let restored = false;
  for (const container of scrollContainers(root)) {
    const key = scrollKey(container);
    if (!key) continue;
    const position = stored.get(key);
    if (!position) continue;
    container.scrollTop = position.top;
    container.scrollLeft = position.left;
    restored = true;
  }
  return restored;
}

function defaultScrollRoot(): ParentNode | undefined {
  return typeof document === "undefined" ? undefined : document;
}

/** Compare query maps while ignoring the region selector, independent of key order. */
export function sameRegionSearch(a: YveeURL, b: YveeURL, regionParam: string): boolean {
  const left = searchPairs(a, regionParam);
  const right = searchPairs(b, regionParam);
  return left.length === right.length &&
    left.every(([key, value], index) => key === right[index]![0] && value === right[index]![1]);
}

/**
 * URL with the region parameter normalized to the region actually rendered.
 * Returns `undefined` when the URL already names a configured region or omits
 * the parameter (the default region needs no query).
 */
export function canonicalRegionURL(page: Page, url: YveeURL): YveeURL | undefined {
  if (!page.regions || !page.regionParam) return undefined;
  const requested = url.params.get(page.regionParam);
  if (!requested || page.regions[requested]) return undefined;
  const id = defaultRegionId(page);
  if (!id) return undefined;
  const params = new URLSearchParams(url.params);
  params.set(page.regionParam, id);
  const search = params.toString();
  return { ...url, search: search ? `?${search}` : "", params };
}

/** Region remembered for one route path, captured when that region became active. */
export interface RememberedRegion {
  /** Region query parameter declared by the page that recorded the snapshot. */
  regionParam: string;
  /** Last active region id. */
  id: string;
  /** Region ids declared by the page when the snapshot was captured. */
  regionIds: string[];
  /**
   * Last active composite id per `regionTree` level (`{ analytics: "analytics/retention" }`).
   * Absent for pages without levels, so older records and plain pages stay
   * unchanged.
   */
  levelViews?: Record<string, string>;
}

const MEMORY_PREFIX = "yvee:region";
const remembered = new Map<string, RememberedRegion>();

/**
 * Storage key for a route path. Exposed for tests and diagnostics only.
 * @internal
 */
export function regionMemoryKey(path: string) {
  return `${MEMORY_PREFIX}:${path}`;
}

/**
 * Remember the active region of an opt-in page for `url.path`. Recording is
 * skipped for pages without `rememberRegion`, and storage failures (private
 * mode, `file:` documents, quota) silently keep the in-memory copy.
 *
 * Pages built from `regionTree` also remember the last composite id seen for
 * each level, so a later bare level id can reopen the view the user left.
 */
export function rememberRegion(page: Page, url: YveeURL, id: string) {
  if (!page.rememberRegion || !page.regions || !page.regionParam) return;
  if (!page.regions[id]) return;
  const levels = regionLevelIds(page.regions);
  let levelViews: Record<string, string> | undefined;
  if (levels.length > 0) {
    levelViews = Object.create(null) as Record<string, string>;
    // Carry the other levels' selections forward when this commit is a plain
    // region or a bare level id. A stale value is dropped rather than restored.
    const previous = recallRegion(url.path)?.levelViews;
    if (previous) {
      for (const [level, view] of Object.entries(previous)) {
        if (levels.includes(level) && page.regions[view]) levelViews[level] = view;
      }
    }
    const level = levels.find(candidate => id.startsWith(`${candidate}/`));
    if (level) levelViews[level] = id;
  }
  const record: RememberedRegion = {
    regionParam: page.regionParam,
    id,
    regionIds: Object.keys(page.regions),
    ...(levelViews && Object.keys(levelViews).length > 0 ? { levelViews } : {}),
  };
  remembered.set(url.path, record);
  const storage = memoryStorage();
  if (!storage) return;
  try { storage.setItem(regionMemoryKey(url.path), JSON.stringify(record)); }
  catch { /* Storage is unavailable or full; the in-memory record still applies. */ }
}

/**
 * Last region remembered for `path`, or `undefined` when nothing was recorded
 * or the record no longer names a region it declared.
 */
export function recallRegion(path: string): RememberedRegion | undefined {
  const record = remembered.get(path) ?? storedRegion(path);
  if (!record) return undefined;
  if (!record.regionIds.includes(record.id)) {
    // The page config changed since the snapshot; never restore a dropped id.
    clearRegionMemory(path);
    return undefined;
  }
  if (record.levelViews) {
    const valid = Object.create(null) as Record<string, string>;
    for (const [level, view] of Object.entries(record.levelViews)) {
      if (typeof view === "string" && record.regionIds.includes(view)) valid[level] = view;
    }
    record.levelViews = valid;
  }
  remembered.set(path, record);
  return record;
}

/**
 * Composite id remembered for the bare level `id` on `path`, or `undefined`
 * when nothing is remembered or the remembered view is no longer declared.
 * When `regions` is supplied (the loaded page), the id must still be a level
 * and the remembered composite must still be one of its keys; without it the
 * snapshot's own `regionIds` guard applies, matching ordinary recall. Explicit
 * composite ids never pass through this helper.
 */
export function levelRegionMemory(
  path: string,
  id: string,
  regions?: Record<string, RegionLoader>,
): string | undefined {
  const record = recallRegion(path);
  const view = record?.levelViews?.[id];
  if (!view || !record.regionIds.includes(view)) return undefined;
  if (!regions) return view;
  if (!regionLevelIds(regions).includes(id)) return undefined;
  return regions[view] ? view : undefined;
}

/** Forget one path's remembered region, or every recorded path when omitted. */
export function clearRegionMemory(path?: string) {
  const storage = memoryStorage();
  if (path !== undefined) {
    remembered.delete(path);
    if (!storage) return;
    try { storage.removeItem(regionMemoryKey(path)); }
    catch { /* Ignore an unavailable store. */ }
    return;
  }
  remembered.clear();
  if (!storage) return;
  try {
    for (let index = storage.length - 1; index >= 0; index--) {
      const key = storage.key(index);
      if (key?.startsWith(`${MEMORY_PREFIX}:`)) storage.removeItem(key);
    }
  } catch { /* Ignore an unavailable store. */ }
}

function memoryStorage(): Storage | undefined {
  try {
    return typeof sessionStorage === "undefined" ? undefined : sessionStorage;
  } catch {
    return undefined;
  }
}

function storedRegion(path: string): RememberedRegion | undefined {
  const storage = memoryStorage();
  if (!storage) return undefined;
  try { return parseRegion(storage.getItem(regionMemoryKey(path))); }
  catch { return undefined; }
}

function parseRegion(raw: string | null): RememberedRegion | undefined {
  if (!raw) return undefined;
  try {
    const value = JSON.parse(raw) as Partial<RememberedRegion>;
    if (!value.regionParam || !value.id) return undefined;
    if (!Array.isArray(value.regionIds)) return undefined;
    if (!value.regionIds.every(id => typeof id === "string")) return undefined;
    const record: RememberedRegion = {
      regionParam: value.regionParam,
      id: value.id,
      regionIds: value.regionIds,
    };
    // Older records have no level map; malformed entries are ignored rather
    // than discarding an otherwise usable plain-region snapshot.
    const levelViews = parseLevelViews(value.levelViews);
    if (levelViews) record.levelViews = levelViews;
    return record;
  } catch {
    return undefined;
  }
}

function parseLevelViews(raw: unknown): Record<string, string> | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const views = Object.create(null) as Record<string, string>;
  let found = false;
  for (const [level, view] of Object.entries(raw)) {
    if (typeof view !== "string") continue;
    views[level] = view;
    found = true;
  }
  return found ? views : undefined;
}

function searchPairs(url: YveeURL, regionParam: string) {
  const pairs: [string, string][] = [];
  for (const [key, value] of url.params) {
    if (key !== regionParam) pairs.push([key, value]);
  }
  pairs.sort(([ak, av], [bk, bv]) =>
    ak === bk
      ? av < bv ? -1 : av > bv ? 1 : 0
      : ak < bk ? -1 : 1,
  );
  return pairs;
}
