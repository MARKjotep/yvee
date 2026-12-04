// src/core/state/batch.core.ts
var depth = 0;
var pending = new Set;
function scheduleState(dispatch) {
  if (depth)
    pending.add(dispatch);
  else
    dispatch();
}
function batch(callback) {
  depth++;
  try {
    const result = callback();
    if (result && typeof result.then === "function") {
      Promise.resolve(result).catch(() => {});
      throw new TypeError("batch callbacks must be synchronous.");
    }
    return result;
  } finally {
    if (--depth === 0) {
      const jobs = [...pending];
      pending.clear();
      for (const dispatch of jobs)
        dispatch();
    }
  }
}

// src/utils.ts
var isBoolean = (value) => typeof value === "boolean";
var isArray = (value) => Array.isArray(value);
var isFunction = (value) => typeof value === "function";
var isObject = (value) => value !== null && typeof value === "object";
var isPlainObject = (value) => isObject(value) && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);

class Mapper extends Map {
  obj(value) {
    if (value) {
      Object.entries(value).forEach(([key, item]) => this.set(key, item));
    }
    return this;
  }
  init(key, value) {
    if (!this.has(key))
      this.set(key, value);
    return this.get(key);
  }
}
var keyInMap = (key, map) => {
  if (!map.has(key))
    map.set(key, new Mapper);
  return map.get(key);
};
var keyInMapArray = (key, map) => {
  if (!map.has(key))
    map.set(key, []);
  return map.get(key);
};
var oItems = (value) => Object.entries(value);
var ngify = (value) => JSON.stringify(value);
var reCamel = (value) => {
  if (value.startsWith("webkit"))
    value = `-${value}`;
  return value.replace(/([a-z])([A-Z])/g, "$1-$2").toLowerCase();
};
var makeID = (length) => {
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
  const digits = "0123456789";
  return Array.from({ length }, (_, index) => {
    const chars = letters + (index ? digits : "");
    return chars.charAt(Math.floor(Math.random() * chars.length));
  }).join("");
};

// src/core/state/hook.stateful.core.ts
var nextHook = 0;
async function StateHook(callback, statefuls, { id = `stateHook:${++nextHook}`, init, signal, scope } = {}) {
  signal?.throwIfAborted();
  scope?.signal.throwIfAborted();
  const hooks = [];
  const smap = () => statefuls.map((st) => st.value);
  const handler = async () => {
    await callback(...smap());
  };
  for (const hook of statefuls) {
    hooks.push(await hook.hook(handler)(id));
  }
  const stop = () => {
    hooks.splice(0).forEach((unhook) => unhook());
    signal?.removeEventListener("abort", stop);
  };
  signal?.addEventListener("abort", stop, { once: true });
  scope?.defer(stop);
  try {
    if (init)
      await handler();
  } catch (error) {
    stop();
    throw error;
  }
  if (signal?.aborted || scope?.disposed)
    stop();
  return stop;
}

// src/$/query.$.ts
var ElementIds = new Map;
var ScopedElementIds = new Map;
var ScopedElementKeys = new Set;
function registerScopedElement(key, element) {
  ScopedElementKeys.add(key);
  ScopedElementIds.set(key, element);
}
function reserveScopedElement(key) {
  ScopedElementKeys.add(key);
}
function clearScopedElement(key) {
  ScopedElementIds.delete(key);
}
function unregisterScopedElement(key) {
  ScopedElementIds.delete(key);
  ScopedElementKeys.delete(key);
}
var getElementById = (key) => {
  if (typeof document === "undefined")
    return;
  if (ScopedElementKeys.has(key)) {
    const scoped = ScopedElementIds.get(key);
    if (scoped?.isConnected && scoped.getAttribute("data-yv-node") === key)
      return scoped;
    ScopedElementIds.delete(key);
    return;
  }
  const cached = ElementIds.get(key);
  if (cached?.isConnected && cached.id === key)
    return cached;
  ElementIds.delete(key);
  const element = document.getElementById(key);
  if (!element)
    return;
  ElementIds.set(key, element);
  return element;
};
function IDNotConnected() {
  const ids = [];
  for (const [id, element] of ElementIds) {
    if (!element.isConnected || element.id !== id) {
      ids.push(id);
      ElementIds.delete(id);
    }
  }
  return ids;
}

// src/core/state/stateful.core.ts
class StateFeedbackError extends Error {
  feedbackLimit;
  constructor(feedbackLimit) {
    super(`State feedback exceeded the configured limit of ${feedbackLimit} notifications.`);
    this.feedbackLimit = feedbackLimit;
    this.name = "StateFeedbackError";
  }
}
class Stateful extends EventTarget {
  options;
  hooks = new Mapper;
  loads = new Mapper;
  states = new Mapper;
  scopedStates = new Map;
  _value;
  listening = false;
  controller = new AbortController;
  pending = new Set;
  failures = [];
  feedbackNotifications = 0;
  feedbackSuppressed = false;
  emitting = 0;
  emit = () => {
    this.controller.abort();
    this.controller = new AbortController;
    const feedbackLimit = this.options.feedbackLimit;
    if (feedbackLimit !== undefined) {
      if (this.feedbackSuppressed)
        return;
      if (this.feedbackNotifications >= feedbackLimit) {
        this.feedbackSuppressed = true;
        this.report(new StateFeedbackError(feedbackLimit));
        return;
      }
      this.feedbackNotifications++;
    }
    this.emitting++;
    try {
      this.dispatchEvent(new CustomEvent("updated", { detail: this._value }));
    } finally {
      this.emitting--;
      this.resetFeedbackIfQuiescent();
    }
  };
  end;
  constructor(value, options = {}) {
    super();
    this.options = options;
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
  set value(newValue) {
    const equals = this.options.equals ?? Object.is;
    if (equals !== false && equals(this._value, newValue))
      return;
    this._value = newValue;
    this.dispatch();
  }
  async flush() {
    while (this.pending.size)
      await Promise.all([...this.pending]);
    const failures = this.failures.splice(0);
    if (failures.length === 1)
      throw failures[0];
    if (failures.length)
      throw new AggregateError(failures, "State updates failed.");
  }
  report(error) {
    this.failures.push(error);
    const event = new CustomEvent("error", { detail: error, cancelable: true });
    this.dispatchEvent(event);
    try {
      if (this.options.onError)
        this.options.onError(error);
      else if (!event.defaultPrevented)
        console.error("Yvee state update failed");
    } catch {
      console.error("Yvee state error handler failed");
    }
  }
  async update(value, update) {
    const errors = [];
    const attempt = async (callback) => {
      try {
        await callback();
      } catch (error) {
        if (update.isCurrent())
          errors.push(error);
      }
    };
    for (const [id, hook] of [...this.hooks.entries()]) {
      if (!update.isCurrent())
        return;
      if (this.hooks.get(id) !== hook)
        continue;
      await attempt(() => hook(update));
    }
    for (const [id, bindings] of this.states) {
      const element = getElementById(id);
      if (!element || !bindings.size) {
        this.states.delete(id);
        continue;
      }
      for (const [entry, binding] of [...bindings.entries()]) {
        if (!update.isCurrent())
          return;
        const owned = () => update.isCurrent() && this.states.get(id)?.get(entry) === binding && getElementById(id) === element;
        if (!owned())
          continue;
        await attempt(() => binding.call(element, value, { signal: update.signal, isCurrent: owned }));
      }
    }
    for (const [key, binding] of [...this.scopedStates]) {
      if (!update.isCurrent())
        return;
      const owned = () => update.isCurrent() && this.scopedStates.get(key) === binding && binding.owner === key && binding.element.isConnected;
      if (owned())
        await attempt(() => binding.callback.call(binding.element, value, { signal: update.signal, isCurrent: owned }));
    }
    if (!update.isCurrent())
      return;
    if (!errors.length) {
      for (const [id, loaded] of [...this.loads.entries()]) {
        if (!update.isCurrent())
          return;
        if (this.loads.get(id) === loaded)
          await attempt(loaded);
      }
      if (update.isCurrent())
        this.dispatchEvent(new CustomEvent("loaded", { detail: value }));
    }
    if (errors.length === 1)
      throw errors[0];
    if (errors.length)
      throw new AggregateError(errors, "State subscribers failed.");
  }
  listen() {
    if (this.options.signal?.aborted)
      return () => {};
    if (!this.listening) {
      const handler = (event) => {
        const controller = this.controller;
        const update = { signal: controller.signal, isCurrent: () => !controller.signal.aborted };
        let stopAbort;
        const aborted = new Promise((resolve) => {
          const done = () => resolve();
          controller.signal.addEventListener("abort", done, { once: true });
          stopAbort = () => controller.signal.removeEventListener("abort", done);
        });
        const work = this.update(event.detail, update).catch((error) => {
          if (update.isCurrent())
            this.report(error);
        });
        const job = Promise.race([work, aborted]).finally(() => {
          stopAbort();
          this.pending.delete(job);
          this.resetFeedbackIfQuiescent();
          this.stopListeningWhenUnused();
        });
        this.pending.add(job);
      };
      let end;
      const abort = () => end();
      this.options.signal?.addEventListener("abort", abort, { once: true });
      this.addEventListener("updated", handler, this.options);
      this.listening = true;
      end = () => {
        if (this.end !== end)
          return;
        const controller = this.controller;
        this.removeEventListener("updated", handler, this.options);
        this.options.signal?.removeEventListener("abort", abort);
        this.controller = new AbortController;
        this.listening = false;
        this.end = undefined;
        controller.abort();
      };
      this.end = end;
    }
    return this.end;
  }
  resetFeedbackIfQuiescent() {
    if (this.options.feedbackLimit !== undefined && !this.emitting && !this.pending.size) {
      this.feedbackNotifications = 0;
      this.feedbackSuppressed = false;
    }
  }
  stopListeningWhenUnused() {
    if (!this.states.size && !this.scopedStates.size && !this.hooks.size && !this.loads.size)
      this.end?.();
  }
  call(callback, entry) {
    return async (id) => {
      keyInMap(id, this.states).set(entry, callback);
      this.listen();
      return () => {
        const entries = this.states.get(id);
        if (entries?.get(entry) === callback)
          entries.delete(entry);
        if (entries && !entries.size)
          this.states.delete(id);
        this.stopListeningWhenUnused();
      };
    };
  }
  callScoped(element, owner, callback) {
    const binding = { element, owner, callback };
    this.scopedStates.set(owner, binding);
    this.listen();
    return () => {
      if (this.scopedStates.get(owner) === binding)
        this.scopedStates.delete(owner);
      this.stopListeningWhenUnused();
    };
  }
  hook(callback) {
    return async (id) => {
      this.hooks.set(id, callback);
      this.listen();
      return () => {
        if (this.hooks.get(id) === callback)
          this.hooks.delete(id);
        this.stopListeningWhenUnused();
      };
    };
  }
  loaded(callback) {
    return (id) => {
      this.loads.set(id, callback);
      this.listen();
      return () => {
        if (this.loads.get(id) === callback)
          this.loads.delete(id);
        this.stopListeningWhenUnused();
      };
    };
  }
  dispatch() {
    scheduleState(this.emit);
  }
}
function State(value, options = {}) {
  return new Stateful(value, options);
}

// src/dom/render/node.dom.ts
class DOM {
  tag;
  attr;
  ctx;
  constructor(tag, attr, ctx) {
    this.tag = tag;
    this.attr = attr;
    this.ctx = ctx;
    if (tag && !/^[A-Za-z][A-Za-z0-9._:-]*$/.test(tag)) {
      throw new TypeError(`Invalid DOM tag name: ${tag}`);
    }
  }
}
async function dom(tag, attr = {}, ...ctx) {
  if (isFunction(tag)) {
    return await tag(attr ?? {}, ...ctx);
  }
  return new DOM(tag, attr ?? {}, ctx);
}
var frag = async (_attr, ...ctx) => new DOM("", {}, ctx);

// src/yvee/rendering/head/config.ts
function asArray(value) {
  if (value === undefined)
    return [];
  return Array.isArray(value) ? value : [value];
}
function combineHead(defaults, page) {
  const defaultSeoCount = asArray(defaults.seo).length;
  const defaultElementCount = asArray(defaults.elements).length;
  return {
    ...defaults,
    ...page,
    base: [...asArray(defaults.base), ...asArray(page.base)],
    meta: [...asArray(defaults.meta), ...asArray(page.meta)],
    link: [...asArray(defaults.link), ...asArray(page.link)],
    script: [...asArray(defaults.script), ...asArray(page.script)],
    css: [...asArray(defaults.css), ...asArray(page.css)],
    js: [...asArray(defaults.js), ...asArray(page.js)],
    elements: [...asArray(defaults.elements), ...asArray(page.elements)],
    seo: [...asArray(defaults.seo), ...asArray(page.seo)],
    seoDefaultCount: defaultSeoCount,
    seoDefaultElementCount: defaultElementCount,
    ...page.title !== undefined ? { seoTitleOrigin: "page" } : defaults.seoTitleOrigin === undefined ? {} : { seoTitleOrigin: defaults.seoTitleOrigin },
    ...page.description !== undefined ? { seoDescriptionOrigin: "page" } : defaults.seoDescriptionOrigin === undefined ? {} : { seoDescriptionOrigin: defaults.seoDescriptionOrigin }
  };
}
function normalizeHeadValue(value) {
  if (value instanceof DOM)
    return { elements: [value] };
  if (typeof value === "string")
    return { style: value };
  return value ?? {};
}

class HeadDefaults {
  values = {};
  head(value) {
    const config = normalizeHeadValue(value);
    if (config.title !== undefined) {
      this.values.title = config.title;
      this.values.seoTitleOrigin = "defaults";
    }
    const style = [this.values.style, config.style].filter(Boolean).join(`
`);
    if (style)
      this.values.style = style;
    if (config.description !== undefined) {
      this.values.description = config.description;
      this.values.seoDescriptionOrigin = "defaults";
    }
    for (const field of ["base", "meta", "link", "script", "css", "js", "elements", "seo"]) {
      const incoming = config[field];
      if (incoming === undefined)
        continue;
      const previous = this.values[field];
      const existing = previous === undefined ? [] : Array.isArray(previous) ? previous : [previous];
      const additions = Array.isArray(incoming) ? incoming : [incoming];
      this.values[field] = [...existing, ...additions];
    }
  }
}
// src/yvee/jsx-runtime.ts
function create(type, props, key) {
  const { children, ...rest } = props ?? {};
  const attr = key != null ? { ...rest, key } : rest;
  const ctx = Array.isArray(children) ? children : children === undefined ? [] : [children];
  return dom(type, attr, ...ctx);
}
function jsxDEV(type, props, key, _isStatic, _source, _self) {
  return create(type, props, key);
}
function Fragment(attr, ...ctx) {
  return frag(attr ?? {}, ...ctx);
}
// src/yvee/routing/region-tree.ts
var LEVEL_METADATA = Symbol("Yvee region level metadata");
function regionLevel(options) {
  return options;
}
function regionTree(entries) {
  const flat = {};
  const levels = {};
  for (const [id, entry] of Object.entries(entries)) {
    if (isRegionLevel(entry))
      defineOwn(levels, id, expandLevel(flat, id, entry));
    else
      addLoader(flat, id, entry);
  }
  Object.defineProperty(flat, LEVEL_METADATA, { value: levels });
  return flat;
}
function regionLevelIds(regions) {
  const metadata = regions[LEVEL_METADATA];
  return metadata ? Object.keys(metadata) : [];
}
function isRegionLevel(entry) {
  return typeof entry !== "function";
}
function expandLevel(flat, levelId, level) {
  const views = Object.keys(level.views);
  if (views.length === 0)
    throw new Error(`Yvee region level "${levelId}" has no views.`);
  const defaultView = level.default ?? views[0];
  if (!Object.hasOwn(level.views, defaultView)) {
    throw new Error(`Yvee region level "${levelId}" default view "${defaultView}" is not declared.`);
  }
  addLoader(flat, levelId, composeLevel(levelId, level.chrome, level.views[defaultView]));
  for (const view of views) {
    addLoader(flat, `${levelId}/${view}`, composeLevel(levelId, level.chrome, level.views[view]));
  }
  return { defaultView, views };
}
function addLoader(flat, id, loader) {
  if (Object.hasOwn(flat, id))
    throw new Error(`Duplicate Yvee region id "${id}" in region tree.`);
  defineOwn(flat, id, loader);
}
function defineOwn(record, key, value) {
  Object.defineProperty(record, key, {
    value,
    enumerable: true,
    configurable: true,
    writable: true
  });
}
var statelessCache = {
  get: () => {
    return;
  },
  set: () => {}
};
var outlets = new WeakMap;
function setOutlet(page, levelId, value) {
  let byLevel = outlets.get(page);
  if (!byLevel) {
    byLevel = new Map;
    outlets.set(page, byLevel);
  }
  byLevel.set(levelId, value);
}
function outletFor(page, levelId) {
  return outlets.get(page)?.get(levelId);
}
function composeLevel(levelId, chrome, leaf) {
  return async () => {
    const [chromeModule, leafModule] = await Promise.all([chrome(), leaf()]);
    const module = {
      default: async ({ page, cache }) => {
        const outlet = await leafModule.default({ page, cache });
        setOutlet(page, levelId, outlet);
        return chromeModule.default({
          page,
          cache: statelessCache,
          outlet: outletFor(page, levelId)
        });
      }
    };
    const head = levelHead(chromeModule, leafModule);
    if (head)
      module.head = head;
    return module;
  };
}
function levelHead(chrome, leaf) {
  if (chrome.head === undefined && leaf.head === undefined)
    return;
  return async ({ page }) => {
    const [chromeHead, leafHead] = await Promise.all([
      headValue(page, chrome),
      headValue(page, leaf)
    ]);
    if (!chromeHead)
      return leafHead;
    if (!leafHead)
      return chromeHead;
    return combineHead(chromeHead, leafHead);
  };
}
async function headValue(page, source) {
  const head = source.head;
  if (head === undefined)
    return;
  const value = typeof head === "function" ? await head({ page }) : await head;
  if (value === undefined || value === null)
    return;
  return normalizeHeadValue(value);
}
export { batch, isBoolean, isArray, isFunction, isObject, isPlainObject, Mapper, keyInMap, keyInMapArray, oItems, ngify, reCamel, makeID, StateHook, registerScopedElement, reserveScopedElement, clearScopedElement, unregisterScopedElement, getElementById, IDNotConnected, Stateful, State, DOM, dom, asArray, combineHead, normalizeHeadValue, HeadDefaults, jsxDEV, Fragment, regionLevel, regionTree, regionLevelIds };
