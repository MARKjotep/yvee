import { inlineContent } from "./trust.dom";
import { Wizard } from "./oz.dom";
import { Stateful, type IStateful, type StateUpdate } from "@/core/state/stateful.core";
import { dom, DOM } from "./node.dom";
import { CATT } from "./cat.dom";
import { isArray, isFunction, isObject, ngify } from "@/utils";
import { Idm } from "./idm.dom";
import type { Elements } from "@/$/query.$";
import type { DOMContext } from "./contracts.dom";
import { escapeHTML } from "./escape.dom";
import { batch } from "@/core/state/batch.core";
import {
  encodeKeyedListKey,
  getKeyedListDescriptor,
  isKeyedList,
  validateKeyedListKeys,
  type KeyedListKey,
} from "./keyed.dom";
import { planKeyedList } from "./keyed-plan.dom";
import type { OutputBudget } from "./output-budget.dom";
import { writeEscapedHTML } from "./escape.dom";

type NestedDOMRenderer = (
  node: DOM,
  parentId: Idm,
  budget?: OutputBudget,
  signal?: AbortSignal,
) => Promise<{ ctx: string; oz: CATT["OZ"] }>;

let renderNestedDOM: NestedDOMRenderer | undefined;

export const setNestedDOMRenderer = (renderer: NestedDOMRenderer) => {
  renderNestedDOM = renderer;
};

const TAGS = [
  "area",
  "base",
  "br",
  "col",
  "command",
  "embed",
  "hr",
  "img",
  "input",
  "keygen",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
];
const hasTag = (tag: string) => TAGS.includes(tag.toLowerCase());

const appendEscaped = (value: unknown, budget?: OutputBudget) => {
  const spans: string[] = [];
  writeEscapedHTML(value, span => {
    budget?.reserveSpan(span);
    spans.push(span);
  });
  return spans.join("");
};

const ctx_value = async (value: unknown, catt: CATT, budget?: OutputBudget, signal?: AbortSignal): Promise<string> => {
  signal?.throwIfAborted();
  const cc = await Promise.resolve(value);
  signal?.throwIfAborted();

  if (isArray(cc)) {
    const results: string[] = [];
    for (const c of cc) {
      signal?.throwIfAborted();
      results.push(await ctx_value(c, catt, budget, signal));
    }
    return results.join("");
  } else if (isKeyedList(cc)) {
    throw new TypeError("keyed() must be a direct child of an explicit list element.");
  } else if (cc instanceof DOM) {
    if (!renderNestedDOM) {
      throw new Error("The DOM renderer has not been initialized.");
    }
    const { ctx, oz } = await renderNestedDOM(cc, catt.IDM, budget, signal);

    catt.OZ.push(oz);
    return ctx;
  } else if (isObject(cc)) {
    if (cc instanceof Set) {
      return appendEscaped([...cc].join(" "), budget);
    }
    return appendEscaped(ngify(cc), budget);
  } else if (isFunction(cc)) {
    signal?.throwIfAborted();
    return await ctx_value((cc as any)(), catt, budget, signal);
  } else if (cc !== undefined && cc !== null) {
    return appendEscaped(cc, budget);
  }
  return "";
};

async function processCTXStatefulWithBudget(value: unknown, xid?: string, nonce?: string, budget?: OutputBudget, signal?: AbortSignal) {
  const ndm = xid ? Idm.fromId(xid, nonce) : new Idm(undefined, 0, nonce);
  const catt = new CATT(ndm.id, ndm);
  const ctx = await ctx_value(value, catt, budget, signal);
  return { ctx, catt };
};

export const processCTXStateful = (value: unknown, xid?: string, nonce?: string) =>
  processCTXStatefulWithBudget(value, xid, nonce);

async function Callback(this: Elements, arg: DOMContext, nonce?: string, update?: StateUpdate, scopedId?: string) {
  const elementId = scopedId ?? this.id;
  if (elementId) {
    const { ctx, catt } = await processCTXStateful(arg, elementId, nonce);
    if (update && !update.isCurrent()) return false;
    if (this.innerHTML !== ctx) {
      this.innerHTML = ctx;
      await Wizard.RPS(catt.OZ, update?.isCurrent);

      return true;
    }
  }

  return false;
}

async function processCTXWithBudget(
  v: DOMContext,
  len: number,
  catt: CATT,
  inner: string[] = [],
  budget?: OutputBudget,
  signal?: AbortSignal,
) {
  signal?.throwIfAborted();
  if (isArray<DOMContext>(v)) {
    const direct = flattenDirectChildren(v);
    const keyedChildren = direct.filter(isKeyedList);
    if (keyedChildren.length) {
      if (keyedChildren.length !== 1 || direct.length !== 1) {
        throw new TypeError("A keyed list must be the only direct child of its list element.");
      }
      inner.push(await renderKeyedList(keyedChildren[0]!, catt, budget, signal));
      return;
    }
    for (const vv of v) {
      signal?.throwIfAborted();
      await processCTXWithBudget(vv, v.length, catt, inner, budget, signal);
    }
  } else if (isKeyedList(v)) {
    inner.push(await renderKeyedList(v, catt, budget, signal));
  } else if (v instanceof Stateful) {
    if (len > 1) {
      await processCTXWithBudget(
        await dom("div", {}, v),
        len,
        catt,
        inner,
        budget,
        signal,
      );
    } else {
      const VL = v.value;
      const entry = VL instanceof DOM ? "dom" : "ctx";
      // Scoped targets use an internal marker and need not have an HTML id.
      const scopedId = catt.scoped ? catt.xid : undefined;
      const { ctx, catt: _ct } = await processCTXStatefulWithBudget(VL, catt.xid + "-0", catt.IDM.nonce, budget, signal);
      catt.xid = _ct.xid;

      inner.push(ctx);
      catt.OZ.push(_ct.OZ);
      catt.states.push(v.call(function (this: Elements, arg: DOMContext, update: StateUpdate) { return Callback.call(this, arg, catt.IDM.nonce, update, scopedId); }, entry));
    }
  } else {
    inner.push(await ctx_value(v, catt, budget, signal));
  }
}

export const processCTX = (v: DOMContext, len: number, catt: CATT, inner: string[] = []) =>
  processCTXWithBudget(v, len, catt, inner);

function flattenDirectChildren(values: readonly DOMContext[]): DOMContext[] {
  const flat: DOMContext[] = [];
  for (const value of values) {
    if (isArray<DOMContext>(value)) flat.push(...flattenDirectChildren(value));
    else flat.push(value);
  }
  return flat;
}

interface KeyedRowInstance {
  key: KeyedListKey;
  readonly slot: string;
  readonly item: Stateful<unknown>;
  readonly index: Stateful<number>;
  readonly html: string;
  readonly oz: import("./oz.dom").OZ;
  activated: boolean;
  setup?: Promise<void>;
}

const VOID_TAGS = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);
const RAW_TEXT_TAGS = new Set(["script", "style", "textarea", "title"]);

async function renderKeyedList(value: unknown, catt: CATT, budget?: OutputBudget, signal?: AbortSignal): Promise<string> {
  signal?.throwIfAborted();
  const { source, options } = getKeyedListDescriptor<unknown>(value as import("./keyed.dom").KeyedList);
  const sourceState = source as Stateful<readonly unknown[]>;
  if (!Array.isArray(sourceState.value)) {
    throw new TypeError("keyed() source value must be an array.");
  }
  const listTag = (catt as CATT & { ownerTag?: string }).ownerTag?.toLowerCase() ?? "";
  if (!listTag || VOID_TAGS.has(listTag) || RAW_TEXT_TAGS.has(listTag) || listTag === "head") {
    throw new TypeError("A keyed list requires a non-void, non-head, non-raw-text list element.");
  }
  if (hasAttributeName(catt.map.keys(), "data-yv-keyed")) throw new TypeError("The data-yv-keyed attribute is reserved by Yvee.");

  const listId = catt.IDM.nextId;
  let rows: KeyedRowInstance[];
  while (true) {
    const checkpoint = budget?.checkpoint();
    const snapshot = [...sourceState.value];
    rows = await prepareInitialRows(snapshot, options, listId, budget, signal);
    signal?.throwIfAborted();
    const latest = sourceState.value;
    if (latest.length === snapshot.length && latest.every((item, index) => Object.is(item, snapshot[index]))) break;
    if (checkpoint) budget!.rollback(checkpoint);
    // These rows have not been staged, so dropping their private State objects
    // releases the abandoned generation without touching live browser owners.
  }
  catt.attr_push("data-yv-keyed", escapeHTML(listId));
  for (const row of rows) catt.OZ.push(row.oz);

  let owner: Elements | undefined;
  let current = rows;
  let nextSlot = rows.length;
  let generation = 0;
  let committing = false;
  let drainingQueue = false;
  const queued: { run: () => Promise<void>; resolve: () => void; reject: (error: unknown) => void }[] = [];
  const disposed = { value: false };

  const releaseRow = (row: KeyedRowInstance) => Wizard.resetScope(row.slot);
  const dispose = () => {
    if (disposed.value) return;
    disposed.value = true;
    generation++;
    const errors: unknown[] = [];
    for (const row of current) {
      try { releaseRow(row); } catch (error) { errors.push(error); }
    }
    if (errors.length) throw new AggregateError(errors, "Keyed row cleanup failed.");
  };

  const install = async (nextSource: readonly unknown[], update: StateUpdate) => {
    const token = ++generation;
    const snapshot = [...nextSource];
    const keys = snapshot.map(item => options.key(item));
    validateKeyedListKeys(keys);
    const oldByKey = new Map(current.map(row => [row.key, row] as const));
    const nextRows: KeyedRowInstance[] = [];
    const newRows: KeyedRowInstance[] = [];
    for (let i = 0; i < snapshot.length; i++) {
      if (!update.isCurrent() || token !== generation || disposed.value) return;
      const key = keys[i]!;
      const old = oldByKey.get(key);
      if (old) {
        nextRows.push(old);
        continue;
      }
      const row = await prepareRow(snapshot[i], i, key, options, `${listId}-r${nextSlot++}`, budget);
      if (!update.isCurrent() || token !== generation || disposed.value) {
        releaseRow(row);
        return;
      }
      nextRows.push(row);
      newRows.push(row);
    }
    const target = owner;
    if (!target || !target.isConnected || !update.isCurrent() || token !== generation || disposed.value) return;
    const existingElements = validateDirectRows(target, current, listId);
    const rowElements = new Map(current.map((row, index) => [row, existingElements[index]!] as const));
    const requiredKey = focusedKey(target, current, rowElements);
    const plan = planKeyedList(current.map(row => row.key), keys, requiredKey !== undefined && keys.includes(requiredKey) ? requiredKey : undefined);
    const additions = new Map<KeyedRowInstance, Element>();
    for (const row of newRows) {
      const element = parseKeyedRow(target, row);
      additions.set(row, element);
      rowElements.set(row, element);
    }
    const matchedKeys = new Set(plan.matchedKeys);
    const retainedRows = current.filter(row => matchedKeys.has(row.key));
    const cleanupErrors: unknown[] = [];
    // Publish the new ownership map before cleanup or setup can re-enter.
    committing = true;
    try {
      current = nextRows;
      for (const row of plan.removedKeys.map(key => oldByKey.get(key)!).filter(Boolean)) {
        rowElements.get(row)?.remove();
        rowElements.delete(row);
      }
      const station = new Set(plan.stationaryIndices);
      let anchor: Element | null = null;
      for (let i = nextRows.length - 1; i >= 0; i--) {
        const row = nextRows[i]!;
        const element = additions.get(row) ?? rowElements.get(row);
        if (!element) throw new Error("A keyed row lost its direct owned element before commit.");
        if (!station.has(i) || !element.isConnected || element.parentElement !== target) {
          moveOwnedRow(target, element, anchor);
        }
        anchor = element;
      }
      for (const row of plan.removedKeys.map(key => oldByKey.get(key)!).filter(Boolean)) {
        try { releaseRow(row); } catch (error) { cleanupErrors.push(error); }
      }
      for (let i = 0; i < current.length; i++) {
        const row = current[i]!;
        if (!oldByKey.has(row.key)) continue;
        batch(() => {
          if (!Object.is(row.item.value, snapshot[i])) row.item.value = snapshot[i];
          if (row.index.value !== i) row.index.value = i;
        });
      }
      // Setup belongs to the row lifetime, not the emission that created it.
      // A later generation can retain and await the same promise, or remove
      // the row without waiting for a user callback to settle.
      for (const row of current.filter(row => !row.activated && !row.setup)) {
        const ownsRow = () => !disposed.value && owner === target && target.isConnected && current.includes(row);
        const stagedItem = row.item.value;
        const stagedIndex = row.index.value;
        row.setup = Wizard.RPS(row.oz, ownsRow).then(async () => {
          if (!ownsRow()) return;
          row.activated = true;
          // A ready callback can delay binding installation while newer list
          // generations publish inputs. Replay only values changed during setup.
          batch(() => {
            if (!Object.is(stagedItem, row.item.value)) row.item.value = row.item.value;
            if (stagedIndex !== row.index.value) row.index.value = row.index.value;
          });
          await Promise.all([row.item.flush(), row.index.flush()]);
        }).catch(error => {
          if (!ownsRow()) return;
          rowElements.get(row)?.remove();
          rowElements.delete(row);
          current = current.filter(existing => existing !== row);
          try { releaseRow(row); }
          catch (cleanupError) { throw new AggregateError([error, cleanupError], "Keyed row setup and cleanup failed."); }
          throw error;
        });
        // The creating emission can be cancelled before it awaits this promise.
        void row.setup.catch(() => {});
      }
    } finally {
      committing = false;
      void drainQueuedUpdates();
    }
    const work = [
      ...retainedRows.map(row => Promise.all([row.item.flush(), row.index.flush()])),
      ...nextRows.map(row => row.setup).filter((setup): setup is Promise<void> => !!setup),
    ];
    const results = await Promise.allSettled(work);
    const errors = [...cleanupErrors, ...results.filter((result): result is PromiseRejectedResult => result.status === "rejected").map(result => result.reason)];
    if (errors.length === 1) throw errors[0];
    if (errors.length) throw new AggregateError(errors, "One or more keyed row cleanups or setups failed.");
  };

  async function drainQueuedUpdates() {
    if (drainingQueue) return;
    drainingQueue = true;
    try {
      while (queued.length) {
        const pending = queued.shift()!;
        try { await pending.run(); pending.resolve(); }
        catch (error) { pending.reject(error); }
      }
    } finally {
      drainingQueue = false;
      if (queued.length) void drainQueuedUpdates();
    }
  }

  const updateSource = async function (this: Elements, next: readonly unknown[], update: StateUpdate) {
    if (disposed.value) return;
    if (owner && owner !== this) throw new Error("Keyed list owner changed before teardown.");
    owner = this;
    if (committing) await new Promise<void>((resolve, reject) => {
      queued.push({ run: () => install(next, update), resolve, reject });
    });
    else await install(next, update);
  };
  const ownerToken = {};
  catt.addOwner(listId, element => {
    owner = element;
    validateDirectRows(element, current, listId);
    for (const row of current) row.activated = true;
    const stop = sourceState.callScoped(element, ownerToken, updateSource);
    return () => {
      if (owner === element) owner = undefined;
      stop();
      dispose();
    };
  });
  return rows.map(row => row.html).join("");
}

async function prepareInitialRows(
  source: readonly unknown[],
  options: ReturnType<typeof getKeyedListDescriptor<unknown>>["options"],
  listId: string,
  budget?: OutputBudget,
  signal?: AbortSignal,
): Promise<KeyedRowInstance[]> {
  signal?.throwIfAborted();
  if (!Array.isArray(source)) throw new TypeError("keyed() source value must be an array.");
  const snapshot = [...source];
  const keys: KeyedListKey[] = [];
  for (const item of snapshot) {
    signal?.throwIfAborted();
    keys.push(options.key(item));
  }
  validateKeyedListKeys(keys);
  const rows: KeyedRowInstance[] = [];
  for (let index = 0; index < snapshot.length; index++) {
    signal?.throwIfAborted();
    rows.push(await prepareRow(snapshot[index], index, keys[index]!, options, `${listId}-r${index}`, budget, signal));
  }
  return rows;
}

async function prepareRow(
  item: unknown,
  index: number,
  key: KeyedListKey,
  options: ReturnType<typeof getKeyedListDescriptor<unknown>>["options"],
  slot: string,
  budget?: OutputBudget,
  signal?: AbortSignal,
): Promise<KeyedRowInstance> {
  signal?.throwIfAborted();
  const itemState = new Stateful(item, { equals: false });
  const indexState = new Stateful(index, { equals: false });
  const rendered = await options.render({ item: itemState as IStateful<unknown>, index: indexState });
  signal?.throwIfAborted();
  if (!(rendered instanceof DOM) || !rendered.tag) throw new TypeError("Each keyed row must render one concrete DOM element.");
  if (hasAttributeName(Object.keys(rendered.attr), "data-yv-key") || hasAttributeName(Object.keys(rendered.attr), "data-yv-row")) throw new TypeError("The data-yv-key and data-yv-row attributes are reserved by Yvee.");
  const row = new DOM(rendered.tag, { ...rendered.attr, "data-yv-key": encodeKeyedListKey(key) }, rendered.ctx);
  if (!renderNestedDOM) throw new Error("The DOM renderer has not been initialized.");
  const result = await renderNestedDOM(row, Idm.fromId(`${slot}-0`, undefined, true, slot), budget, signal);
  signal?.throwIfAborted();
  return { key, slot, item: itemState, index: indexState, html: result.ctx, oz: result.oz, activated: false };
}

function hasAttributeName(names: Iterable<string>, target: string) {
  for (const name of names) if (name.toLowerCase() === target) return true;
  return false;
}

function validateDirectRows(parent: Elements, rows: readonly KeyedRowInstance[], listId: string): Element[] {
  const elements = Array.from(parent.children);
  if (parent.getAttribute("data-yv-keyed") !== listId || parent.childNodes.length !== rows.length || elements.length !== rows.length || elements.some((element, index) => element.getAttribute("data-yv-key") !== encodeKeyedListKey(rows[index]!.key) || element.getAttribute("data-yv-row") !== rows[index]!.slot)) {
    throw new Error("Keyed list direct children changed or were repaired by the browser parser.");
  }
  return elements;
}

function parseKeyedRow(parent: Elements, row: KeyedRowInstance): Element {
  const range = document.createRange();
  range.selectNodeContents(parent);
  const fragment = range.createContextualFragment(row.html);
  if (fragment.childNodes.length !== 1 || fragment.firstElementChild?.getAttribute("data-yv-key") !== encodeKeyedListKey(row.key) || fragment.firstElementChild?.getAttribute("data-yv-row") !== row.slot) {
    throw new TypeError("A keyed row must parse to exactly one direct element with its reserved key marker.");
  }
  return fragment.firstElementChild;
}

function focusedKey(parent: Elements, rows: readonly KeyedRowInstance[], rowElements: ReadonlyMap<KeyedRowInstance, Element>): KeyedListKey | undefined {
  const active = parent.ownerDocument.activeElement;
  const row = rows.find(candidate => {
    const element = rowElements.get(candidate);
    return !!element && !!active && (element === active || element.contains(active));
  });
  return row?.key;
}

function moveOwnedRow(parent: Elements, row: Element, anchor: Element | null) {
  const moveBefore = (parent as Elements & { moveBefore?: (node: Node, child: Node | null) => void }).moveBefore;
  if (moveBefore && row.isConnected && parent.isConnected && row.ownerDocument === parent.ownerDocument) moveBefore.call(parent, row, anchor);
  else parent.insertBefore(row, anchor);
}

export class CTX {
  closing: string;
  private budget: OutputBudget | undefined;
  private signal: AbortSignal | undefined;
  constructor(
    public tag: string = "",
    public ctx: DOMContext[],
  ) {
    const selfClosing = hasTag(tag);
    this.closing = selfClosing ? "" : `</${tag}>`;
  }
  static withBudget(tag: string, ctx: DOMContext[], budget?: OutputBudget, signal?: AbortSignal) {
    const context = new CTX(tag, ctx);
    context.budget = budget;
    context.signal = signal;
    return context;
  }
  private async process(
    catt: CATT,
    ctx: DOMContext[] = this.ctx,
    inner: string[] = [],
  ) {
    const direct = flattenDirectChildren(ctx);
    const keyedChildren = direct.filter(isKeyedList);
    if (keyedChildren.length) {
      if (keyedChildren.length !== 1 || direct.length !== 1) {
        throw new TypeError("A keyed list must be the only direct child of its list element.");
      }
      inner.push(await renderKeyedList(keyedChildren[0]!, catt, this.budget, this.signal));
      return inner.join("");
    }
    for (const ct of ctx) {
      this.signal?.throwIfAborted();
      const resolved = await Promise.resolve(ct);
      this.signal?.throwIfAborted();
      await processCTXWithBudget(resolved, ctx.length, catt, inner, this.budget, this.signal);
    }
    return inner.join("");
  }
  async get(catt: CATT) {
    this.signal?.throwIfAborted();
    const elementId = catt.xid;
    if (this.tag && (catt.events.size || catt.states.length)) catt.id = elementId;
    const openingPrefix = this.tag ? `<${this.tag}` : "";
    const initialAttributeKeys = new Set(catt.map.keys());
    const initialAttributes = this.budget && this.tag
      ? (() => {
          this.budget!.reserveSpan(openingPrefix);
          const attributes = catt.renderAttrBudgeted(this.budget!);
          this.budget!.reserveSpan(">");
          return attributes;
        })()
      : undefined;
    let ctx: string;
    const rawTag = this.tag.toLowerCase();
    if (rawTag === "script" || rawTag === "style") {
      const flatten = async (value: unknown): Promise<string> => {
        this.signal?.throwIfAborted();
        const resolved = await value;
        this.signal?.throwIfAborted();
        if (Array.isArray(resolved)) {
          let combined = "";
          for (const child of resolved) {
            this.signal?.throwIfAborted();
            combined += await flatten(child);
          }
          return combined;
        }
        if (typeof resolved === "function") {
          this.signal?.throwIfAborted();
          return flatten(resolved());
        }
        if (resolved == null) return "";
        if (typeof resolved !== "string" && typeof resolved !== "number") throw new TypeError("Inline script/style children must be static text.");
        const text = String(resolved);
        this.budget?.reserveSpan(text);
        return text;
      };
      ctx = inlineContent(rawTag, await flatten(this.ctx));
    } else ctx = await this.process(catt);

    this.signal?.throwIfAborted();
    // Descendant traversal can discover state/event bindings that were not
    // visible while attributes were first populated. Give this owner the ID
    // those bindings need before late attributes and OZ registration are read.
    const needsLateOwnerId = catt.scoped
      ? !catt.map.has("data-yv-node")
      : catt.id === undefined;
    if (this.tag && needsLateOwnerId && (catt.events.size || catt.states.length)) {
      catt.id = elementId;
    }

    const lateAttributes = this.budget && this.tag
      ? catt.renderAttrBudgeted(this.budget, initialAttributeKeys)
      : "";
    const opening = this.tag
      ? `${openingPrefix}${initialAttributes === undefined ? catt.attr : initialAttributes + lateAttributes}>`
      : "";

    if (!this.tag) return ctx;
    if (hasTag(this.tag)) {
      if (ctx) throw new TypeError(`<${this.tag}> cannot contain child content.`);
      return opening;
    }

    //
    const closing = this.closing;
    this.budget?.reserveSpan(closing);
    return `${opening}${ctx}${closing}`;
  }
}
