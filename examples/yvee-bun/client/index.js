import {
  batch,
  isBoolean,
  isArray,
  isFunction,
  isObject,
  isPlainObject,
  Mapper,
  keyInMap,
  keyInMapArray,
  oItems,
  ngify,
  reCamel,
  makeID,
  StateHook,
  registerScopedElement,
  reserveScopedElement,
  clearScopedElement,
  unregisterScopedElement,
  getElementById,
  IDNotConnected,
  Stateful,
  State,
  DOM,
  dom,
  asArray,
  combineHead,
  normalizeHeadValue,
  HeadDefaults,
  jsxDEV,
  Fragment,
  regionLevel,
  regionTree
} from "./index-7hpw8cfd.js";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __name = (target, name) => {
  Object.defineProperty(target, "name", {
    value: name,
    enumerable: false,
    configurable: true
  });
  return target;
};
var __knownSymbol = (name, symbol) => (symbol = Symbol[name]) ? symbol : Symbol.for("Symbol." + name);
var __typeError = (msg) => {
  throw TypeError(msg);
};
var __defNormalProp = (obj, key, value) => (key in obj) ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __accessCheck = (obj, member, msg) => member.has(obj) || __typeError("Cannot " + msg);
var __privateIn = (member, obj) => Object(obj) !== obj ? __typeError('Cannot use the "in" operator on this value') : member.has(obj);
var __privateGet = (obj, member, getter) => (__accessCheck(obj, member, "read from private field"), getter ? getter.call(obj) : member.get(obj));
var __privateSet = (obj, member, value, setter) => (__accessCheck(obj, member, "write to private field"), setter ? setter.call(obj, value) : member.set(obj, value), value);
var __privateMethod = (obj, member, method) => (__accessCheck(obj, member, "access private method"), method);
var __decoratorStart = (base) => [, , , __create(base?.[__knownSymbol("metadata")] ?? null)];
var __decoratorStrings = ["class", "method", "getter", "setter", "accessor", "field", "value", "get", "set"];
var __expectFn = (fn) => fn !== undefined && typeof fn !== "function" ? __typeError("Function expected") : fn;
var __decoratorContext = (kind, name, done, metadata, fns) => ({
  kind: __decoratorStrings[kind],
  name,
  metadata,
  addInitializer: (fn) => done._ ? __typeError("Already initialized") : fns.push(__expectFn(fn || null))
});
var __decoratorMetadata = (array, target) => __defNormalProp(target, __knownSymbol("metadata"), array[3]);
var __runInitializers = (array, flags, self, value) => {
  for (var i = 0, fns = array[flags >> 1], n = fns && fns.length;i < n; i++)
    flags & 1 ? fns[i].call(self) : value = fns[i].call(self, value);
  return value;
};
var __decorateElement = (array, flags, name, decorators, target, extra) => {
  var fn, it, done, ctx, access, k = flags & 7, s = !!(flags & 8), p = !!(flags & 16);
  var j = k > 3 ? array.length + 1 : k ? s ? 1 : 2 : 0, key = __decoratorStrings[k + 5];
  var initializers = k > 3 && (array[j - 1] = []), extraInitializers = array[j] || (array[j] = []);
  var desc = k && (!p && !s && (target = target.prototype), k < 5 && (k > 3 || !p) && __getOwnPropDesc(k < 4 ? target : {
    get [name]() {
      return __privateGet(this, extra);
    },
    set [name](x) {
      __privateSet(this, extra, x);
    }
  }, name));
  k ? p && k < 4 && __name(extra, (k > 2 ? "set " : k > 1 ? "get " : "") + name) : __name(target, name);
  for (var i = decorators.length - 1;i >= 0; i--) {
    ctx = __decoratorContext(k, name, done = {}, array[3], extraInitializers);
    if (k) {
      ctx.static = s, ctx.private = p, access = ctx.access = { has: p ? (x) => __privateIn(target, x) : (x) => (name in x) };
      if (k ^ 3)
        access.get = p ? (x) => (k ^ 1 ? __privateGet : __privateMethod)(x, target, k ^ 4 ? extra : desc.get) : (x) => x[name];
      if (k > 2)
        access.set = p ? (x, y) => __privateSet(x, target, y, k ^ 4 ? extra : desc.set) : (x, y) => x[name] = y;
    }
    it = (0, decorators[i])(k ? k < 4 ? p ? extra : desc[key] : k > 4 ? undefined : { get: desc.get, set: desc.set } : target, ctx);
    done._ = 1;
    if (k ^ 4 || it === undefined)
      __expectFn(it) && (k > 4 ? initializers.unshift(it) : k ? p ? extra = it : desc[key] = it : target = it);
    else if (typeof it !== "object" || it === null)
      __typeError("Object expected");
    else
      __expectFn(fn = it.get) && (desc.get = fn), __expectFn(fn = it.set) && (desc.set = fn), __expectFn(fn = it.init) && initializers.unshift(fn);
  }
  return k || __decoratorMetadata(array, target), desc && __defProp(target, name, desc), p ? k ^ 4 ? extra : desc : target;
};
var __chunkGraphs;
var __chunkSeen;
var __chunkNonce;
var __preload = (id, seenOnly) => {
  for (var [base, graph, ids] of __chunkGraphs || [])
    for (var stack = [id], g = globalThis, d = g.document, head, j, node, k, link;j = stack.pop(); )
      if (!__chunkSeen[j] && (node = graph[j])) {
        __chunkSeen[j] = 1;
        for (k = 1;k < node.length; k++)
          stack.push(ids[node[k]]);
        if (!seenOnly && j !== id && (head = d && d.head)) {
          if (__chunkNonce === undefined)
            __chunkNonce = (k = d.querySelector("meta[property=csp-nonce]")) && (k.nonce || k.getAttribute("nonce")) || "";
          link = d.createElement("link");
          link.rel = "modulepreload";
          link.crossOrigin = "";
          if (__chunkNonce)
            link.nonce = __chunkNonce;
          link.href = new g.URL(node[0], base);
          head.appendChild(link);
        }
      }
};
var __chunks = (base, ids, nodes, entry) => {
  for (var graph = {}, i = 0;i < ids.length; i++)
    graph[ids[i]] = nodes[i];
  (__chunkGraphs ||= []).push([base, graph, ids]);
  __chunkSeen ||= {};
  __preload(ids[entry], 1);
};
__chunks(import.meta.url,["p6z4bsrw","g1kjwysn","cj9z3a1z","74hcggfs","g8qft6n9","s23g2zhv","84vp8c1z","vt5871m9","vm7sw11v","7s4fp5ke","t0q7ry84","rhr1rdqy","5vv2qre4","7hpw8cfd","8ad58cx1"],[["./index.js",13],["./shell-g1kjwysn.js",13,14],["./home-cj9z3a1z.js",13],["./metadata-74hcggfs.js",13],["./studio-g8qft6n9.js",13],["./tasks-s23g2zhv.js",13],["./features-84vp8c1z.js",13],["./async-dom-vt5871m9.js",13],["./overview-vm7sw11v.js",13],["./chrome-7s4fp5ke.js",13,14],["./overview-t0q7ry84.js",13],["./retention-rhr1rdqy.js",13],["./settings-5vv2qre4.js",13],["./index-7hpw8cfd.js"],["./index-8ad58cx1.js",13]],0);

// src/core/ref.core.ts
class RefState extends EventTarget {
  current;
  constructor(current) {
    super();
    this.current = current;
  }
  get value() {
    return this.current;
  }
  get clone() {
    if (typeof Element !== "undefined" && this.current instanceof Element) {
      return this.current;
    }
    return structuredClone(this.current);
  }
  set value(value) {
    if (Object.is(this.current, value))
      return;
    this.current = value;
    this.dispatchEvent(new CustomEvent("updated", { detail: value }));
  }
}

class Ref {
  state = new RefState(undefined);
  get element() {
    return this.state.value;
  }
  set element(element) {
    this.state.value = element;
  }
  get $() {
    return this.state.value;
  }
}

// src/dom/render/escape.dom.ts
var ESCAPES = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#039;"
};
function writeEscapedHTML(input, append) {
  const value = String(input);
  let spanStart = 0;
  for (let index = 0;index < value.length; index++) {
    const escaped = ESCAPES[value[index]];
    if (escaped === undefined)
      continue;
    if (spanStart < index)
      append(value.slice(spanStart, index));
    append(escaped);
    spanStart = index + 1;
  }
  if (spanStart < value.length)
    append(value.slice(spanStart));
}
var escapeHTML = (input) => {
  const spans = [];
  writeEscapedHTML(input, (span) => spans.push(span));
  return spans.join("");
};

// src/dom/render/trust.dom.ts
function validateAttribute(name, value) {
  if (!/^[A-Za-z_:][A-Za-z0-9:._-]*$/.test(name)) {
    throw new TypeError(`Invalid attribute name: ${name}`);
  }
  const key = name.toLowerCase();
  if (key.startsWith("on") || key === "srcdoc") {
    throw new TypeError(`Executable attribute is not supported: ${name}`);
  }
  if (value === false || value == null)
    return;
  const text = String(value);
  if (key === "srcset" || key === "imagesrcset") {
    if (/data:/i.test(text))
      throw new TypeError("Data URLs are not supported in srcset.");
    for (const candidate of text.split(","))
      validateURL(candidate.trim().split(/\s+/)[0] ?? "", key);
  } else if (["href", "src", "action", "formaction", "poster", "cite", "background", "xlink:href", "data"].includes(key)) {
    validateURL(text, key);
  }
}
function validateURL(value, attribute) {
  const normalized = value.replace(/[\u0000-\u0020\u007f]/g, "");
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(normalized)?.[1]?.toLowerCase();
  if (!scheme || ["http", "https"].includes(scheme))
    return;
  if ((attribute === "href" || attribute === "xlink:href") && ["mailto", "tel"].includes(scheme))
    return;
  if (attribute === "src" && /^data:image\/(?:png|gif|jpeg|webp|avif);base64,[a-z0-9+/=]*$/i.test(normalized))
    return;
  throw new TypeError(`Unsupported URL scheme in ${attribute}: ${scheme}`);
}
function inlineContent(tag, value) {
  const text = String(value ?? "");
  if (new RegExp(`</${tag}(?:[\\t\\n\\f\\r />]|$)`, "i").test(text) || tag === "script" && /<!--|<script[\t\n\f\r />]/i.test(text)) {
    throw new TypeError(`Unsafe inline ${tag} content; use an external file or serializePayload for JSON.`);
  }
  return text;
}
function serializePayload(value) {
  const json = JSON.stringify(value, (_key, item) => {
    if (typeof item === "bigint" || typeof item === "function" || typeof item === "symbol" || item === undefined || typeof item === "number" && !Number.isFinite(item)) {
      throw new TypeError("Bootstrap payload must contain JSON-serializable values.");
    }
    return item;
  });
  if (json === undefined)
    throw new TypeError("Bootstrap payload must be JSON-serializable.");
  return json.replace(/[<>&\u2028\u2029]/g, (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`);
}
function renderJSONScript(value, options) {
  return `<script type="application/json" id="${escapeHTML(options.id)}"${options.nonce === undefined ? "" : ` nonce="${escapeHTML(options.nonce)}"`}${options.owner === undefined ? "" : ` data-yvee-owner="${escapeHTML(options.owner)}"`}>${serializePayload(value)}</script>`;
}
function renderJSONScriptBounded(value, options, budget) {
  const json = JSON.stringify(value, (_key, item) => {
    if (typeof item === "bigint" || typeof item === "function" || typeof item === "symbol" || item === undefined || typeof item === "number" && !Number.isFinite(item)) {
      throw new TypeError("Bootstrap payload must contain JSON-serializable values.");
    }
    return item;
  });
  if (json === undefined)
    throw new TypeError("Bootstrap payload must be JSON-serializable.");
  const output = [];
  const append = (span) => {
    budget.reserveSpan(span);
    output.push(span);
  };
  append('<script type="application/json" id="');
  writeEscapedHTML(options.id, append);
  append('"');
  if (options.nonce !== undefined) {
    append(' nonce="');
    writeEscapedHTML(options.nonce, append);
    append('"');
  }
  if (options.owner !== undefined) {
    append(' data-yvee-owner="');
    writeEscapedHTML(options.owner, append);
    append('"');
  }
  append(">");
  let start = 0;
  for (let index = 0;index < json.length; index++) {
    const char = json[index];
    if (char !== "<" && char !== ">" && char !== "&" && char !== "\u2028" && char !== "\u2029")
      continue;
    if (start < index)
      append(json.slice(start, index));
    append(`\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`);
    start = index + 1;
  }
  if (start < json.length)
    append(json.slice(start));
  append("</script>");
  return output.join("");
}

// src/$/renderer.$.ts
var renderer;
var setContentRenderer = (next) => {
  renderer = next;
  return () => {
    if (renderer === next)
      renderer = undefined;
  };
};

// src/core/disposal.core.ts
class DisposalScope {
  controller = new AbortController;
  cleanups = new Set;
  get signal() {
    return this.controller.signal;
  }
  get disposed() {
    return this.signal.aborted;
  }
  defer(cleanup) {
    let active = true;
    const release = () => {
      if (!active)
        return;
      active = false;
      this.cleanups.delete(release);
      cleanup();
    };
    if (this.disposed)
      release();
    else
      this.cleanups.add(release);
    return release;
  }
  own(resource) {
    this.defer(() => {
      if ("dispose" in resource)
        resource.dispose();
      else
        resource.close();
    });
    return resource;
  }
  listen(target, type, listener, options) {
    if (this.disposed)
      return () => {};
    target.addEventListener(type, listener, options);
    return this.defer(() => target.removeEventListener(type, listener, options));
  }
  timeout(callback, ms) {
    if (this.disposed)
      return () => {};
    const timer = setTimeout(() => {
      release();
      if (!this.disposed)
        callback();
    }, ms);
    const release = this.defer(() => clearTimeout(timer));
    return release;
  }
  dispose() {
    if (this.disposed)
      return;
    this.controller.abort();
    const errors = [];
    for (const cleanup of [...this.cleanups].reverse()) {
      try {
        cleanup();
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length)
      throw new AggregateError(errors, "Resource cleanup failed.");
  }
}

// src/dom/render/oz.dom.ts
var nativeListeners = new Map;
var listener = (E, type, fn) => {
  E.addEventListener(type, fn);
  let active = true;
  const cleanup = () => {
    if (!active)
      return;
    active = false;
    E.removeEventListener(type, fn);
    const listeners = nativeListeners.get(E);
    listeners?.delete(cleanup);
    if (listeners?.size === 0)
      nativeListeners.delete(E);
  };
  let listeners = nativeListeners.get(E);
  if (!listeners)
    nativeListeners.set(E, listeners = new Set);
  listeners.add(cleanup);
  return cleanup;
};
function releaseDetachedNativeListeners() {
  for (const [element, cleanups] of nativeListeners) {
    if (element.isConnected)
      continue;
    for (const cleanup of [...cleanups])
      cleanup();
  }
}
function findOwnedElement(id) {
  if (typeof document === "undefined")
    return;
  const matches = Array.from(document.querySelectorAll("[data-yv-keyed]")).filter((element) => element.getAttribute("data-yv-keyed") === id);
  if (matches.length > 1)
    throw new Error("A keyed list ownership marker must be unique in the document.");
  return matches[0];
}

class OZ {
  scopedTargets = new Map;
  pendingTargets = new Set;
  pendingOwners = new Set;
  owners = new Map;
  activeOwners = new Map;
  tokens = new Map;
  events = new Mapper;
  states = new Mapper;
  windowEvents = new Mapper;
  documentEvents = new Mapper;
  windowListenerStops = new Map;
  documentListenerStops = new Map;
  resetST = new Mapper;
  resetEV = new Mapper;
  get keys() {
    return [...new Set([...this.states.keys(), ...this.events.keys()])];
  }
  get ownerKeys() {
    return [...this.owners.keys()];
  }
  addOwner(id, activate) {
    this.owners.set(id, activate);
    this.pendingOwners.add(id);
    return this;
  }
  addScopedTarget(id, rowScope) {
    this.scopedTargets.set(id, rowScope);
    this.pendingTargets.add(id);
    return this;
  }
  set(catt) {
    const { id, events, states } = catt;
    if (id) {
      if (events.size)
        this.events.set(id, events);
      if (states.length)
        this.states.set(id, states);
    }
    return this;
  }
  push(_OZ) {
    _OZ.scopedTargets.forEach((scope, id) => {
      this.scopedTargets.set(id, scope);
      this.pendingTargets.add(id);
    });
    _OZ.owners.forEach((activate, id) => {
      this.owners.set(id, activate);
      this.pendingOwners.add(id);
    });
    _OZ.events.forEach((event, id) => {
      event.forEach((fn, type) => {
        keyInMap(id, this.events).set(type, fn);
      });
    });
    _OZ.states.forEach((states, id) => {
      keyInMapArray(id, this.states).push(...states);
    });
    return this;
  }
  async stage(isCurrent = () => true) {
    releaseDetachedNativeListeners();
    const targets = [...this.pendingTargets];
    const owners = [...this.pendingOwners].map((id) => [id, this.owners.get(id)]);
    const events = [...this.events.entries()];
    const states = [...this.states.entries()];
    for (const id of targets)
      this.pendingTargets.delete(id);
    for (const [id] of owners)
      this.pendingOwners.delete(id);
    for (const id of targets) {
      const rowScope = this.scopedTargets.get(id);
      reserveScopedElement(id);
      const matches = typeof document === "undefined" ? [] : Array.from(document.querySelectorAll(`[data-yv-node="${CSS.escape(id)}"]`));
      const roots = rowScope && typeof document !== "undefined" ? Array.from(document.querySelectorAll(`[data-yv-row="${CSS.escape(rowScope)}"]`)) : [];
      const validRow = !rowScope || matches.length === 1 && roots.length === 1 && (roots[0] === matches[0] || roots[0].contains(matches[0]));
      if (matches.length !== 1 || !validRow) {
        clearScopedElement(id);
        throw new Error(`Scoped DOM target '${id}' is missing, duplicated, or outside its keyed row.`);
      }
      registerScopedElement(id, matches[0]);
    }
    for (const [id, ev] of events) {
      if (!isCurrent())
        return this;
      this.events.delete(id);
      const E = getElementById(id);
      if (!E) {
        continue;
      }
      const token = {};
      this.tokens.set(id, token);
      const owned = () => isCurrent() && this.tokens.get(id) === token && getElementById(id) === E;
      const retain = (cleanup) => {
        if (owned())
          keyInMapArray(id, this.resetEV).push(cleanup);
        else
          cleanup();
      };
      const eread = ev.get("ready");
      if (eread) {
        const er = await eread.apply(E, [E]);
        if (isFunction(er)) {
          retain(er);
        }
      }
      if (!owned())
        return this;
      let ctr = 0;
      for (const [type, event] of ev.entries()) {
        if (!owned())
          return this;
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
            const it = await event.apply(E, [E]);
            if (!owned())
              return this;
            const fiit = isArray(it[0]) ? it : it[0] ? [it] : [];
            if (!fiit.length)
              break;
            for (const fi of fiit) {
              const [cb, statefuls, ini, isloaded] = fi;
              if (!statefuls || statefuls.length === 0)
                continue;
              const sst = isArray(statefuls) ? statefuls : [statefuls];
              if (!sst.length)
                break;
              const smap = () => sst.map((st) => st.value);
              const handler = () => cb(...smap());
              if (ini)
                await handler();
              if (!owned())
                return this;
              if (isloaded) {
                for (const st of sst) {
                  keyInMapArray(id, this.resetST).push(st.loaded(handler)(`${id}_loaded${ctr++}`));
                }
                continue;
              }
              for (const st of sst) {
                keyInMapArray(id, this.resetST).push(await st.call(handler, `${id}_state${ctr}`)(id));
              }
              ctr++;
            }
            break;
          case "paste":
            if (type.startsWith("doc")) {
              const tp = type.replace(/^doc/, "");
              this.documentEvents.init(tp, new Mapper).set(id, event);
            } else {
              this.documentEvents.init(type, new Mapper).set(id, event);
            }
            break;
          case "resize":
          case "beforeunload":
          case "popstate":
            this.windowEvents.init(type, new Mapper).set(id, event);
            break;
          default:
            if (type.startsWith("win")) {
              const tp = type.replace(/^win/, "");
              this.windowEvents.init(tp, new Mapper).set(id, event);
            } else {
              keyInMapArray(id, this.resetEV).push(listener(E, type, event));
            }
        }
      }
    }
    this.processWindowEvents;
    this.processDocumentEvents;
    for (const [id, v] of states) {
      if (!isCurrent())
        return this;
      this.states.delete(id);
      if (!getElementById(id))
        continue;
      const token = this.tokens.get(id) ?? {};
      this.tokens.set(id, token);
      for (const f of v) {
        const stop = await f(id);
        if (!isCurrent() || this.tokens.get(id) !== token) {
          stop();
          return this;
        }
        keyInMapArray(id, this.resetST).push(stop);
      }
    }
    for (const [id, activate] of owners) {
      if (!isCurrent())
        return this;
      const element = findOwnedElement(id);
      if (!element)
        throw new Error(`Keyed list owner '${id}' is missing from the rendered tree.`);
      const active = this.activeOwners.get(id);
      if (active?.element === element)
        continue;
      if (active) {
        this.activeOwners.delete(id);
        active.cleanup();
      }
      const cleanup = activate(element);
      this.activeOwners.set(id, { element, cleanup });
    }
    return this;
  }
  get processWindowEvents() {
    const WinListener = (evnt, wt) => {
      let ticking = false;
      const _scrll = (e) => {
        if (!ticking) {
          window.requestAnimationFrame(() => {
            wt.forEach((cb, id) => {
              const D = getElementById(id);
              if (D) {
                cb.call(D, e);
              } else {
                this.windowEvents.get(evnt)?.delete(id);
              }
            });
            ticking = false;
          });
          ticking = true;
        }
      };
      const _cb = (e) => {
        wt.forEach((cb, id) => {
          const D = getElementById(id);
          if (D) {
            cb.call(D, e);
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
        if (!this.windowListenerStops.has(evnt))
          this.windowListenerStops.set(evnt, WinListener(evnt, st));
      } else if (this.windowListenerStops.has(evnt)) {
        this.windowListenerStops.get(evnt)();
        this.windowListenerStops.delete(evnt);
      }
    });
    return this;
  }
  get processDocumentEvents() {
    const DocListener = (evnt, wt) => {
      let ticking = false;
      const _scrll = (e) => {
        if (!ticking) {
          window.requestAnimationFrame(() => {
            wt.forEach((cb, id) => {
              const D = getElementById(id);
              if (D) {
                cb.call(D, e);
              } else {
                this.documentEvents.get(evnt)?.delete(id);
              }
            });
            ticking = false;
          });
          ticking = true;
        }
      };
      const _cb = (e) => {
        wt.forEach((cb, id) => {
          const D = getElementById(id);
          if (D) {
            cb.call(D, e);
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
        if (!this.documentListenerStops.has(evnt))
          this.documentListenerStops.set(evnt, DocListener(evnt, st));
      } else if (this.documentListenerStops.has(evnt)) {
        this.documentListenerStops.get(evnt)();
        this.documentListenerStops.delete(evnt);
      }
    });
    return this;
  }
  reset(id) {
    const errors = [];
    id.forEach((st) => {
      this.pendingTargets.delete(st);
      if (this.scopedTargets.delete(st))
        unregisterScopedElement(st);
      this.tokens.delete(st);
      this.events.delete(st);
      this.states.delete(st);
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
      for (const cleanup of [...this.resetEV.get(st) ?? [], ...this.resetST.get(st) ?? []]) {
        try {
          cleanup();
        } catch (error) {
          errors.push(error);
        }
      }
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
  resetScope(prefix) {
    const ids = new Set([
      ...this.scopedTargets.keys(),
      ...this.tokens.keys(),
      ...this.events.keys(),
      ...this.states.keys(),
      ...this.resetEV.keys(),
      ...this.resetST.keys()
    ]);
    for (const group of [...this.windowEvents.values(), ...this.documentEvents.values()]) {
      for (const id of group.keys())
        ids.add(id);
    }
    const scopedIds = [...ids].filter((id) => id === prefix || id.startsWith(`${prefix}-`));
    const errors = [];
    try {
      this.reset(scopedIds);
    } catch (error) {
      errors.push(error);
    }
    try {
      this.resetOwners((id) => id === prefix || id.startsWith(`${prefix}-`));
    } catch (error) {
      errors.push(error);
    }
    if (errors.length === 1)
      throw errors[0];
    if (errors.length)
      throw new AggregateError(errors, "Keyed scope cleanup failed.");
    return this;
  }
  resetOwners(select) {
    const errors = [];
    for (const [id, active] of [...this.activeOwners]) {
      if (!select(id) || this.activeOwners.get(id) !== active)
        continue;
      this.activeOwners.delete(id);
      try {
        active.cleanup();
      } catch (error) {
        errors.push(error);
      }
    }
    for (const id of [...this.owners.keys()])
      if (select(id)) {
        this.owners.delete(id);
        this.pendingOwners.delete(id);
      }
    if (errors.length)
      throw new AggregateError(errors, "Keyed owner cleanup failed.");
  }
  resetDisconnectedOwners() {
    this.resetOwners((id) => {
      const active = this.activeOwners.get(id);
      return !!active && (!active.element.isConnected || active.element.getAttribute("data-yv-keyed") !== id);
    });
  }
  async RPS(oz, isCurrent = () => true) {
    if (!isCurrent())
      return this;
    const ids = IDNotConnected();
    this.reset(ids);
    this.resetDisconnectedOwners();
    if (oz) {
      const zk = oz.keys;
      const ownerKeys = oz.ownerKeys;
      if (zk.length || ownerKeys.length) {
        if (zk.length)
          this.reset(zk);
        try {
          await this.push(oz).stage(isCurrent);
        } catch (primaryError) {
          const rollbackErrors = [];
          try {
            this.reset(zk);
          } catch (error) {
            rollbackErrors.push(error);
          }
          try {
            const owners = new Set(ownerKeys);
            this.resetOwners((id) => owners.has(id));
          } catch (error) {
            rollbackErrors.push(error);
          }
          if (rollbackErrors.length) {
            throw new AggregateError([primaryError, ...rollbackErrors], "OZ staging failed and rollback encountered cleanup errors.");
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
var Wizard = new OZ;

// src/yvee/rendering/head/asset.ts
function resolveHeadAssets(head) {
  const baseHref = String(head.base?.at(-1)?.href ?? "/");
  const documentBase = new URL(baseHref, "http://yvee.local");
  const rootRelative = baseHref.startsWith("/");
  const resolve = (value) => {
    if (!value.startsWith("./") && !value.startsWith("../"))
      return value;
    const resolved = new URL(value, documentBase);
    return rootRelative ? `${resolved.pathname}${resolved.search}${resolved.hash}` : resolved.href;
  };
  const resolveField = (attributes, field) => {
    const value = attributes[field];
    if (typeof value !== "string")
      return attributes;
    const resolved = resolve(value);
    return resolved === value ? attributes : { ...attributes, [field]: resolved };
  };
  const resolveList = (values, rewrite) => {
    let changed = false;
    const next = values.map((value) => {
      const rewritten = rewrite(value);
      if (rewritten !== value)
        changed = true;
      return rewritten;
    });
    return changed ? next : values;
  };
  const resolveStrings = (values) => {
    if (!Array.isArray(values))
      return resolve(values);
    return resolveList(values, resolve);
  };
  const resolved = { ...head };
  if (head.link)
    resolved.link = resolveList(head.link, (link) => resolveField(link, "href"));
  if (head.script)
    resolved.script = resolveList(head.script, (script) => resolveField(script, "src"));
  if (head.css !== undefined)
    resolved.css = resolveStrings(head.css);
  if (head.js !== undefined)
    resolved.js = resolveStrings(head.js);
  return resolved;
}

// src/dom/render/idm.dom.ts
class Idm {
  nonce;
  scopedTargets;
  scopedRow;
  counter;
  baseId;
  constructor(seed, counter = 0, nonce, scopedTargets = false, scopedRow) {
    this.nonce = nonce;
    this.scopedTargets = scopedTargets;
    this.scopedRow = scopedRow;
    this.baseId = seed || makeID(4);
    this.counter = Number.isSafeInteger(counter) && counter >= 0 ? counter : 0;
  }
  static fromId(id, nonce, scopedTargets = false, scopedRow) {
    const match = /^(.*)-(\d+)$/.exec(id);
    if (!match || !match[1])
      return new Idm(id, 0, nonce, scopedTargets, scopedRow);
    return new Idm(match[1], Number(match[2]), nonce, scopedTargets, scopedRow);
  }
  get id() {
    return `${this.baseId}-${this.counter}`;
  }
  get nextId() {
    return `${this.baseId}-${this.counter++}`;
  }
  get childId() {
    return Idm.fromId(`${this.nextId}-0`, this.nonce, this.scopedTargets, this.scopedRow);
  }
  takeScopedRow() {
    const row = this.scopedRow;
    this.scopedRow = undefined;
    return row;
  }
  append(prefix = "h") {
    return Idm.fromId(`${prefix}${this.id}`, this.nonce, this.scopedTargets, this.scopedRow);
  }
}

// src/dom/attr/value.dom.ts
var booleanAttributes = new Set([
  "allowfullscreen",
  "async",
  "autofocus",
  "autoplay",
  "checked",
  "controls",
  "default",
  "defer",
  "disabled",
  "formnovalidate",
  "hidden",
  "inert",
  "ismap",
  "itemscope",
  "loop",
  "multiple",
  "muted",
  "nomodule",
  "novalidate",
  "open",
  "playsinline",
  "readonly",
  "required",
  "reversed",
  "selected"
]);
var isBooleanAttribute = (name) => booleanAttributes.has(name.toLowerCase());
var attr_value_source = (value, attributeName) => {
  if (isArray(value)) {
    return value.filter((item) => item !== undefined).join(" ");
  }
  if (isPlainObject(value))
    return ngify(value);
  if (isFunction(value))
    return attr_value_source(value(), attributeName);
  if (value === undefined || value === null)
    return "";
  if (isBoolean(value) && isBooleanAttribute(attributeName ?? "") && value) {
    return "";
  }
  return String(value);
};
var attr_value = (value, attributeName) => escapeHTML(attr_value_source(value, attributeName));
var attr_value_spanned = (value, attributeName, append) => {
  writeEscapedHTML(attr_value_source(value, attributeName), append);
};
var dom_attr_value = (value, attributeName) => {
  if (isArray(value)) {
    return value.filter((item) => item !== undefined).join(" ");
  }
  if (isPlainObject(value))
    return ngify(value);
  if (isFunction(value))
    return dom_attr_value(value(), attributeName);
  if (value === undefined || value === null)
    return "";
  if (isBoolean(value) && isBooleanAttribute(attributeName ?? "") && value) {
    return "";
  }
  return String(value);
};

// src/dom/render/cat.dom.ts
var isDeferredAttributeValue = (value) => typeof value === "object" && value !== null && value.__boundedAttributeValue === true;

class CATT {
  xid;
  IDM;
  map = new Mapper;
  states = [];
  events = new Mapper;
  OZ;
  internalId;
  scoped = false;
  boundedAttributes = false;
  constructor(xid, IDM = new Idm, _OZ) {
    this.xid = xid;
    this.IDM = IDM;
    this.OZ = _OZ ?? new OZ;
    this.scoped = IDM.scopedTargets;
  }
  ownerTag = "";
  addOwner(id, activate) {
    this.OZ.addOwner(id, activate);
  }
  setScopedRow(id) {
    if (this.map.has("data-yv-row"))
      throw new TypeError("The data-yv-row attribute is reserved by Yvee.");
    this.map.set("data-yv-row", [escapeHTML(id)]);
  }
  attr_push(key, val, pre) {
    const ky = pre ?? key;
    validateAttribute(ky, undefined);
    if (pre === "style" && !/^(?:--[A-Za-z0-9_-]+|-?[A-Za-z][A-Za-z0-9-]*)$/.test(key)) {
      return;
    }
    if (!this.map.has(ky))
      this.map.set(ky, []);
    if (pre)
      this.map.get(ky).push(`${reCamel(key)}:`, val, ";");
    else
      this.map.get(ky).push(val);
  }
  get attr() {
    let _attr_arr = [""];
    this.map.forEach((v, k) => {
      const vv = v.map((part) => isDeferredAttributeValue(part) ? attr_value(part.value, part.attributeName) : part).join("");
      _attr_arr.push(vv ? `${k}="${vv}"` : k);
    });
    return _attr_arr.join(" ");
  }
  renderAttrBudgeted(budget, skipKeys = new Set) {
    let output = "";
    this.map.forEach((values, key) => {
      if (skipKeys.has(key))
        return;
      const prefix = ` ${key}`;
      budget.reserveSpan(prefix);
      output += prefix;
      if (!values.length) {
        return;
      }
      const checkpoint = budget.checkpoint();
      const openQuote = '="';
      budget.reserveSpan(openQuote);
      let valueOutput = "";
      for (const value of values) {
        if (isDeferredAttributeValue(value)) {
          attr_value_spanned(value.value, value.attributeName, (span) => {
            budget.reserveSpan(span);
            valueOutput += span;
          });
        } else {
          budget.reserveSpan(value);
          valueOutput += value;
        }
      }
      if (!valueOutput) {
        budget.rollback(checkpoint);
        return;
      }
      output += openQuote + valueOutput;
      budget.reserveSpan('"');
      output += '"';
    });
    return output;
  }
  set id(id) {
    if (this.scoped) {
      if (this.map.has("data-yv-node"))
        throw new TypeError("The data-yv-node attribute is reserved by Yvee.");
      this.internalId = id;
      this.map.set("data-yv-node", [escapeHTML(id)]);
      this.OZ.addScopedTarget(id, this.IDM.scopedRow);
      return;
    }
    if (!this.map.has("id")) {
      this.internalId = id;
      this.map.set("id", [escapeHTML(id)]);
    }
  }
  get id() {
    return this.internalId ?? this.map.get("id")?.join("");
  }
  setId(id) {
    this.internalId = id;
  }
}

// src/dom/render/keyed.dom.ts
var descriptors = new WeakSet;
function isKeyedList(value) {
  return typeof value === "object" && value !== null && descriptors.has(value);
}
function getKeyedListDescriptor(value) {
  if (!isKeyedList(value))
    throw new TypeError("Invalid Yvee keyed list descriptor.");
  return value;
}
function encodeKeyedListKey(key) {
  if (typeof key === "string") {
    let encoded = "s";
    for (let i = 0;i < key.length; i++)
      encoded += key.charCodeAt(i).toString(16).padStart(4, "0");
    return encoded;
  }
  if (typeof key !== "number" || !Number.isFinite(key)) {
    throw new TypeError("keyed() keys must be strings or finite numbers.");
  }
  return `n${String(Object.is(key, -0) ? 0 : key)}`;
}
function validateKeyedListKeys(keys) {
  const seen = new Set;
  for (const key of keys) {
    encodeKeyedListKey(key);
    if (seen.has(key))
      throw new TypeError(`Duplicate keyed() key: ${String(key)}.`);
    seen.add(key);
  }
}

// src/dom/render/keyed-plan.dom.ts
function planKeyedList(previous, next, requiredKey) {
  validateKeyedListKeys(previous);
  validateKeyedListKeys(next);
  const nextOrder = Object.freeze([...next]);
  const previousPositions = new Map;
  const nextSet = new Set;
  previous.forEach((key, index) => previousPositions.set(key, index));
  for (const key of nextOrder)
    nextSet.add(key);
  const matchedKeys = nextOrder.filter((key) => previousPositions.has(key));
  const removedKeys = previous.filter((key) => !nextSet.has(key));
  const previousSet = new Set(previous);
  const addedKeys = nextOrder.filter((key) => !previousSet.has(key));
  const sequence = nextOrder.map((key, nextIndex) => ({
    nextIndex,
    previousIndex: previousPositions.get(key)
  })).filter((entry) => entry.previousIndex !== undefined);
  let stationaryIndices;
  if (requiredKey === undefined) {
    stationaryIndices = lisIndices(sequence, 0, sequence.length);
  } else {
    const anchor = sequence.find((entry) => Object.is(entry.previousIndex, previousPositions.get(requiredKey)) && entryKey(nextOrder, entry.nextIndex, requiredKey));
    if (!previousPositions.has(requiredKey) || !nextSet.has(requiredKey) || !anchor) {
      throw new RangeError("Required stationary keyed row must exist in both list orders.");
    }
    const anchorPosition = anchor.previousIndex;
    const leftEnd = sequence.findIndex((entry) => entry.nextIndex === anchor.nextIndex);
    const left = sequence.slice(0, leftEnd).filter((entry) => entry.previousIndex < anchorPosition);
    const right = sequence.slice(leftEnd + 1).filter((entry) => entry.previousIndex > anchorPosition);
    stationaryIndices = [
      ...lisIndices(left, 0, left.length),
      anchor.nextIndex,
      ...lisIndices(right, 0, right.length)
    ];
  }
  return Object.freeze({
    nextOrder,
    matchedKeys: Object.freeze(matchedKeys),
    removedKeys: Object.freeze(removedKeys),
    addedKeys: Object.freeze(addedKeys),
    stationaryIndices: Object.freeze(stationaryIndices)
  });
}
function entryKey(order, index, key) {
  return order[index] === key || typeof key === "number" && Object.is(order[index], -0) && Object.is(key, 0);
}
function lisIndices(entries, start, end) {
  const tails = [];
  const tailEntry = [];
  const predecessor = new Array(end - start).fill(-1);
  for (let i = start;i < end; i++) {
    const value = entries[i].previousIndex;
    let low = 0;
    let high = tails.length;
    while (low < high) {
      const mid = low + high >>> 1;
      if (tails[mid] < value)
        low = mid + 1;
      else
        high = mid;
    }
    tails[low] = value;
    predecessor[i - start] = low > 0 ? tailEntry[low - 1] : -1;
    tailEntry[low] = i;
  }
  if (!tailEntry.length)
    return [];
  const result = [];
  let cursor = tailEntry[tails.length - 1];
  while (cursor >= 0) {
    result.push(entries[cursor].nextIndex);
    cursor = predecessor[cursor - start];
  }
  result.reverse();
  return result;
}

// src/dom/render/ctx.dom.ts
var renderNestedDOM;
var setNestedDOMRenderer = (renderer) => {
  renderNestedDOM = renderer;
};
var TAGS = [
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
  "wbr"
];
var hasTag = (tag) => TAGS.includes(tag.toLowerCase());
var appendEscaped = (value, budget) => {
  const spans = [];
  writeEscapedHTML(value, (span) => {
    budget?.reserveSpan(span);
    spans.push(span);
  });
  return spans.join("");
};
var ctx_value = async (value, catt, budget, signal) => {
  signal?.throwIfAborted();
  const cc = await Promise.resolve(value);
  signal?.throwIfAborted();
  if (isArray(cc)) {
    const results = [];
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
    return await ctx_value(cc(), catt, budget, signal);
  } else if (cc !== undefined && cc !== null) {
    return appendEscaped(cc, budget);
  }
  return "";
};
async function processCTXStatefulWithBudget(value, xid, nonce, budget, signal) {
  const ndm = xid ? Idm.fromId(xid, nonce) : new Idm(undefined, 0, nonce);
  const catt = new CATT(ndm.id, ndm);
  const ctx = await ctx_value(value, catt, budget, signal);
  return { ctx, catt };
}
var processCTXStateful = (value, xid, nonce) => processCTXStatefulWithBudget(value, xid, nonce);
async function Callback(arg, nonce, update, scopedId) {
  const elementId = scopedId ?? this.id;
  if (elementId) {
    const { ctx, catt } = await processCTXStateful(arg, elementId, nonce);
    if (update && !update.isCurrent())
      return false;
    if (this.innerHTML !== ctx) {
      this.innerHTML = ctx;
      await Wizard.RPS(catt.OZ, update?.isCurrent);
      return true;
    }
  }
  return false;
}
async function processCTXWithBudget(v, len, catt, inner = [], budget, signal) {
  signal?.throwIfAborted();
  if (isArray(v)) {
    const direct = flattenDirectChildren(v);
    const keyedChildren = direct.filter(isKeyedList);
    if (keyedChildren.length) {
      if (keyedChildren.length !== 1 || direct.length !== 1) {
        throw new TypeError("A keyed list must be the only direct child of its list element.");
      }
      inner.push(await renderKeyedList(keyedChildren[0], catt, budget, signal));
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
      await processCTXWithBudget(await dom("div", {}, v), len, catt, inner, budget, signal);
    } else {
      const VL = v.value;
      const entry = VL instanceof DOM ? "dom" : "ctx";
      const scopedId = catt.scoped ? catt.xid : undefined;
      const { ctx, catt: _ct } = await processCTXStatefulWithBudget(VL, catt.xid + "-0", catt.IDM.nonce, budget, signal);
      catt.xid = _ct.xid;
      inner.push(ctx);
      catt.OZ.push(_ct.OZ);
      catt.states.push(v.call(function(arg, update) {
        return Callback.call(this, arg, catt.IDM.nonce, update, scopedId);
      }, entry));
    }
  } else {
    inner.push(await ctx_value(v, catt, budget, signal));
  }
}
function flattenDirectChildren(values) {
  const flat = [];
  for (const value of values) {
    if (isArray(value))
      flat.push(...flattenDirectChildren(value));
    else
      flat.push(value);
  }
  return flat;
}
var VOID_TAGS = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);
var RAW_TEXT_TAGS = new Set(["script", "style", "textarea", "title"]);
async function renderKeyedList(value, catt, budget, signal) {
  signal?.throwIfAborted();
  const { source, options } = getKeyedListDescriptor(value);
  const sourceState = source;
  if (!Array.isArray(sourceState.value)) {
    throw new TypeError("keyed() source value must be an array.");
  }
  const listTag = catt.ownerTag?.toLowerCase() ?? "";
  if (!listTag || VOID_TAGS.has(listTag) || RAW_TEXT_TAGS.has(listTag) || listTag === "head") {
    throw new TypeError("A keyed list requires a non-void, non-head, non-raw-text list element.");
  }
  if (hasAttributeName(catt.map.keys(), "data-yv-keyed"))
    throw new TypeError("The data-yv-keyed attribute is reserved by Yvee.");
  const listId = catt.IDM.nextId;
  let rows;
  while (true) {
    const checkpoint = budget?.checkpoint();
    const snapshot = [...sourceState.value];
    rows = await prepareInitialRows(snapshot, options, listId, budget, signal);
    signal?.throwIfAborted();
    const latest = sourceState.value;
    if (latest.length === snapshot.length && latest.every((item, index) => Object.is(item, snapshot[index])))
      break;
    if (checkpoint)
      budget.rollback(checkpoint);
  }
  catt.attr_push("data-yv-keyed", escapeHTML(listId));
  for (const row of rows)
    catt.OZ.push(row.oz);
  let owner;
  let current = rows;
  let nextSlot = rows.length;
  let generation = 0;
  let committing = false;
  let drainingQueue = false;
  const queued = [];
  const disposed = { value: false };
  const releaseRow = (row) => Wizard.resetScope(row.slot);
  const dispose = () => {
    if (disposed.value)
      return;
    disposed.value = true;
    generation++;
    const errors = [];
    for (const row of current) {
      try {
        releaseRow(row);
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length)
      throw new AggregateError(errors, "Keyed row cleanup failed.");
  };
  const install = async (nextSource, update) => {
    const token = ++generation;
    const snapshot = [...nextSource];
    const keys = snapshot.map((item) => options.key(item));
    validateKeyedListKeys(keys);
    const oldByKey = new Map(current.map((row) => [row.key, row]));
    const nextRows = [];
    const newRows = [];
    for (let i = 0;i < snapshot.length; i++) {
      if (!update.isCurrent() || token !== generation || disposed.value)
        return;
      const key = keys[i];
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
    if (!target || !target.isConnected || !update.isCurrent() || token !== generation || disposed.value)
      return;
    const existingElements = validateDirectRows(target, current, listId);
    const rowElements = new Map(current.map((row, index) => [row, existingElements[index]]));
    const requiredKey = focusedKey(target, current, rowElements);
    const plan = planKeyedList(current.map((row) => row.key), keys, requiredKey !== undefined && keys.includes(requiredKey) ? requiredKey : undefined);
    const additions = new Map;
    for (const row of newRows) {
      const element = parseKeyedRow(target, row);
      additions.set(row, element);
      rowElements.set(row, element);
    }
    const matchedKeys = new Set(plan.matchedKeys);
    const retainedRows = current.filter((row) => matchedKeys.has(row.key));
    const cleanupErrors = [];
    committing = true;
    try {
      current = nextRows;
      for (const row of plan.removedKeys.map((key) => oldByKey.get(key)).filter(Boolean)) {
        rowElements.get(row)?.remove();
        rowElements.delete(row);
      }
      const station = new Set(plan.stationaryIndices);
      let anchor = null;
      for (let i = nextRows.length - 1;i >= 0; i--) {
        const row = nextRows[i];
        const element = additions.get(row) ?? rowElements.get(row);
        if (!element)
          throw new Error("A keyed row lost its direct owned element before commit.");
        if (!station.has(i) || !element.isConnected || element.parentElement !== target) {
          moveOwnedRow(target, element, anchor);
        }
        anchor = element;
      }
      for (const row of plan.removedKeys.map((key) => oldByKey.get(key)).filter(Boolean)) {
        try {
          releaseRow(row);
        } catch (error) {
          cleanupErrors.push(error);
        }
      }
      for (let i = 0;i < current.length; i++) {
        const row = current[i];
        if (!oldByKey.has(row.key))
          continue;
        batch(() => {
          if (!Object.is(row.item.value, snapshot[i]))
            row.item.value = snapshot[i];
          if (row.index.value !== i)
            row.index.value = i;
        });
      }
      for (const row of current.filter((row) => !row.activated && !row.setup)) {
        const ownsRow = () => !disposed.value && owner === target && target.isConnected && current.includes(row);
        const stagedItem = row.item.value;
        const stagedIndex = row.index.value;
        row.setup = Wizard.RPS(row.oz, ownsRow).then(async () => {
          if (!ownsRow())
            return;
          row.activated = true;
          batch(() => {
            if (!Object.is(stagedItem, row.item.value))
              row.item.value = row.item.value;
            if (stagedIndex !== row.index.value)
              row.index.value = row.index.value;
          });
          await Promise.all([row.item.flush(), row.index.flush()]);
        }).catch((error) => {
          if (!ownsRow())
            return;
          rowElements.get(row)?.remove();
          rowElements.delete(row);
          current = current.filter((existing) => existing !== row);
          try {
            releaseRow(row);
          } catch (cleanupError) {
            throw new AggregateError([error, cleanupError], "Keyed row setup and cleanup failed.");
          }
          throw error;
        });
        row.setup.catch(() => {});
      }
    } finally {
      committing = false;
      drainQueuedUpdates();
    }
    const work = [
      ...retainedRows.map((row) => Promise.all([row.item.flush(), row.index.flush()])),
      ...nextRows.map((row) => row.setup).filter((setup) => !!setup)
    ];
    const results = await Promise.allSettled(work);
    const errors = [...cleanupErrors, ...results.filter((result) => result.status === "rejected").map((result) => result.reason)];
    if (errors.length === 1)
      throw errors[0];
    if (errors.length)
      throw new AggregateError(errors, "One or more keyed row cleanups or setups failed.");
  };
  async function drainQueuedUpdates() {
    if (drainingQueue)
      return;
    drainingQueue = true;
    try {
      while (queued.length) {
        const pending = queued.shift();
        try {
          await pending.run();
          pending.resolve();
        } catch (error) {
          pending.reject(error);
        }
      }
    } finally {
      drainingQueue = false;
      if (queued.length)
        drainQueuedUpdates();
    }
  }
  const updateSource = async function(next, update) {
    if (disposed.value)
      return;
    if (owner && owner !== this)
      throw new Error("Keyed list owner changed before teardown.");
    owner = this;
    if (committing)
      await new Promise((resolve, reject) => {
        queued.push({ run: () => install(next, update), resolve, reject });
      });
    else
      await install(next, update);
  };
  const ownerToken = {};
  catt.addOwner(listId, (element) => {
    owner = element;
    validateDirectRows(element, current, listId);
    for (const row of current)
      row.activated = true;
    const stop = sourceState.callScoped(element, ownerToken, updateSource);
    return () => {
      if (owner === element)
        owner = undefined;
      stop();
      dispose();
    };
  });
  return rows.map((row) => row.html).join("");
}
async function prepareInitialRows(source, options, listId, budget, signal) {
  signal?.throwIfAborted();
  if (!Array.isArray(source))
    throw new TypeError("keyed() source value must be an array.");
  const snapshot = [...source];
  const keys = [];
  for (const item of snapshot) {
    signal?.throwIfAborted();
    keys.push(options.key(item));
  }
  validateKeyedListKeys(keys);
  const rows = [];
  for (let index = 0;index < snapshot.length; index++) {
    signal?.throwIfAborted();
    rows.push(await prepareRow(snapshot[index], index, keys[index], options, `${listId}-r${index}`, budget, signal));
  }
  return rows;
}
async function prepareRow(item, index, key, options, slot, budget, signal) {
  signal?.throwIfAborted();
  const itemState = new Stateful(item, { equals: false });
  const indexState = new Stateful(index, { equals: false });
  const rendered = await options.render({ item: itemState, index: indexState });
  signal?.throwIfAborted();
  if (!(rendered instanceof DOM) || !rendered.tag)
    throw new TypeError("Each keyed row must render one concrete DOM element.");
  if (hasAttributeName(Object.keys(rendered.attr), "data-yv-key") || hasAttributeName(Object.keys(rendered.attr), "data-yv-row"))
    throw new TypeError("The data-yv-key and data-yv-row attributes are reserved by Yvee.");
  const row = new DOM(rendered.tag, { ...rendered.attr, "data-yv-key": encodeKeyedListKey(key) }, rendered.ctx);
  if (!renderNestedDOM)
    throw new Error("The DOM renderer has not been initialized.");
  const result = await renderNestedDOM(row, Idm.fromId(`${slot}-0`, undefined, true, slot), budget, signal);
  signal?.throwIfAborted();
  return { key, slot, item: itemState, index: indexState, html: result.ctx, oz: result.oz, activated: false };
}
function hasAttributeName(names, target) {
  for (const name of names)
    if (name.toLowerCase() === target)
      return true;
  return false;
}
function validateDirectRows(parent, rows, listId) {
  const elements = Array.from(parent.children);
  if (parent.getAttribute("data-yv-keyed") !== listId || parent.childNodes.length !== rows.length || elements.length !== rows.length || elements.some((element, index) => element.getAttribute("data-yv-key") !== encodeKeyedListKey(rows[index].key) || element.getAttribute("data-yv-row") !== rows[index].slot)) {
    throw new Error("Keyed list direct children changed or were repaired by the browser parser.");
  }
  return elements;
}
function parseKeyedRow(parent, row) {
  const range = document.createRange();
  range.selectNodeContents(parent);
  const fragment = range.createContextualFragment(row.html);
  if (fragment.childNodes.length !== 1 || fragment.firstElementChild?.getAttribute("data-yv-key") !== encodeKeyedListKey(row.key) || fragment.firstElementChild?.getAttribute("data-yv-row") !== row.slot) {
    throw new TypeError("A keyed row must parse to exactly one direct element with its reserved key marker.");
  }
  return fragment.firstElementChild;
}
function focusedKey(parent, rows, rowElements) {
  const active = parent.ownerDocument.activeElement;
  const row = rows.find((candidate) => {
    const element = rowElements.get(candidate);
    return !!element && !!active && (element === active || element.contains(active));
  });
  return row?.key;
}
function moveOwnedRow(parent, row, anchor) {
  const moveBefore = parent.moveBefore;
  if (moveBefore && row.isConnected && parent.isConnected && row.ownerDocument === parent.ownerDocument)
    moveBefore.call(parent, row, anchor);
  else
    parent.insertBefore(row, anchor);
}

class CTX {
  tag;
  ctx;
  closing;
  budget;
  signal;
  constructor(tag = "", ctx) {
    this.tag = tag;
    this.ctx = ctx;
    const selfClosing = hasTag(tag);
    this.closing = selfClosing ? "" : `</${tag}>`;
  }
  static withBudget(tag, ctx, budget, signal) {
    const context = new CTX(tag, ctx);
    context.budget = budget;
    context.signal = signal;
    return context;
  }
  async process(catt, ctx = this.ctx, inner = []) {
    const direct = flattenDirectChildren(ctx);
    const keyedChildren = direct.filter(isKeyedList);
    if (keyedChildren.length) {
      if (keyedChildren.length !== 1 || direct.length !== 1) {
        throw new TypeError("A keyed list must be the only direct child of its list element.");
      }
      inner.push(await renderKeyedList(keyedChildren[0], catt, this.budget, this.signal));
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
  async get(catt) {
    this.signal?.throwIfAborted();
    const elementId = catt.xid;
    if (this.tag && (catt.events.size || catt.states.length))
      catt.id = elementId;
    const openingPrefix = this.tag ? `<${this.tag}` : "";
    const initialAttributeKeys = new Set(catt.map.keys());
    const initialAttributes = this.budget && this.tag ? (() => {
      this.budget.reserveSpan(openingPrefix);
      const attributes = catt.renderAttrBudgeted(this.budget);
      this.budget.reserveSpan(">");
      return attributes;
    })() : undefined;
    let ctx;
    const rawTag = this.tag.toLowerCase();
    if (rawTag === "script" || rawTag === "style") {
      const flatten = async (value) => {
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
        if (resolved == null)
          return "";
        if (typeof resolved !== "string" && typeof resolved !== "number")
          throw new TypeError("Inline script/style children must be static text.");
        const text = String(resolved);
        this.budget?.reserveSpan(text);
        return text;
      };
      ctx = inlineContent(rawTag, await flatten(this.ctx));
    } else
      ctx = await this.process(catt);
    this.signal?.throwIfAborted();
    const needsLateOwnerId = catt.scoped ? !catt.map.has("data-yv-node") : catt.id === undefined;
    if (this.tag && needsLateOwnerId && (catt.events.size || catt.states.length)) {
      catt.id = elementId;
    }
    const lateAttributes = this.budget && this.tag ? catt.renderAttrBudgeted(this.budget, initialAttributeKeys) : "";
    const opening = this.tag ? `${openingPrefix}${initialAttributes === undefined ? catt.attr : initialAttributes + lateAttributes}>` : "";
    if (!this.tag)
      return ctx;
    if (hasTag(this.tag)) {
      if (ctx)
        throw new TypeError(`<${this.tag}> cannot contain child content.`);
      return opening;
    }
    const closing = this.closing;
    this.budget?.reserveSpan(closing);
    return `${opening}${ctx}${closing}`;
  }
}
// src/dom/attr/attr.dom.ts
var boundedAttributeValue = (value, attributeName) => ({
  __boundedAttributeValue: true,
  value,
  attributeName
});
var isValidAttributeName = (name) => /^[A-Za-z_:][A-Za-z0-9:._-]*$/.test(name);
var isValidStyleName = (name) => /^(?:--[A-Za-z0-9_-]+|-?[A-Za-z][A-Za-z0-9-]*)$/.test(name);
function Callback2(attr, pre) {
  switch (pre ?? attr) {
    case "style":
      return function(value) {
        this.style.setProperty(attr.startsWith("--") ? attr : reCamel(attr), dom_attr_value(value));
      };
    default:
      return function(value) {
        if (isBooleanAttribute(attr) && (typeof value === "boolean" || value == null)) {
          this.toggleAttribute(attr, value === true);
          return;
        }
        const text = dom_attr_value(value, attr);
        validateAttribute(attr, text);
        this.setAttribute(attr, text);
      };
  }
}

class ATTR {
  attr;
  constructor(attr = {}) {
    this.attr = attr;
  }
  get(catt, attr = this.attr, pre) {
    return this.populate(catt, attr, pre);
  }
  getBounded(catt) {
    catt.boundedAttributes = true;
    this.populate(catt, this.attr);
  }
  populate(catt, attr, pre) {
    const valueForOutput = (value, attributeName) => catt.boundedAttributes ? boundedAttributeValue(attr_value_source(value, attributeName), attributeName) : attr_value(value, attributeName);
    const processValue = (k, v) => {
      if (pre !== "style" && isBooleanAttribute(k) && (v === false || v === null)) {
        return;
      }
      if (pre !== "style" && !(v instanceof Stateful) && !isObject(v))
        validateAttribute(k, dom_attr_value(v, k));
      if (isArray(v)) {
        if (!pre)
          validateAttribute(k, dom_attr_value(v));
        catt.attr_push(k, valueForOutput(v, pre ? undefined : k), pre);
      } else if (v instanceof Stateful) {
        const entry = pre ? `${pre}_${k}` : k;
        catt.states.push(v.call(Callback2(k, pre), entry));
        processValue(k, v.value);
      } else if (isObject(v)) {
        if (isPlainObject(v) && !pre) {
          this.populate(catt, v, k);
        }
      } else {
        catt.attr_push(k, valueForOutput(v, pre ? undefined : k), pre);
      }
    };
    oItems(attr).forEach(([k, v]) => {
      const ok = String(k);
      if (catt.scoped && (ok.toLowerCase() === "data-yv-node" || ok.toLowerCase() === "data-yv-row"))
        throw new TypeError(`The ${ok} attribute is reserved by Yvee.`);
      if (!(pre === "style" ? isValidStyleName(ok) : isValidAttributeName(ok))) {
        return;
      }
      if (ok === "id" && v !== undefined) {
        catt.setId(dom_attr_value(v instanceof Stateful ? v.value : v));
      }
      if (ok === "ref") {
        if (v instanceof Ref) {
          catt.events.obj({
            element() {
              v.element = this;
              return () => {
                if (v.element === this)
                  v.element = undefined;
              };
            }
          });
        }
      } else if (["on"].includes(ok)) {
        isObject(attr.on) && catt.events.obj(attr.on);
      } else {
        if (v === undefined)
          return;
        processValue(ok, v);
      }
    });
  }
  unload(x) {
    let value;
    if (x in this.attr) {
      value = this.attr[x];
      delete this.attr[x];
    }
    return value;
  }
}

// src/dom/render/render.dom.ts
async function renderDom(node, pid = new Idm) {
  return renderDomWithBudget(node, pid);
}
async function renderDomWithBudget(node, pid = new Idm, budget, signal) {
  const { tag, attr: attr2, ctx } = await Promise.resolve(node);
  const idm = pid instanceof Idm ? pid : Idm.fromId(pid);
  const id = idm.nextId;
  const catt = new CATT(id, idm);
  const nonceAttr = ["script", "style"].includes(tag.toLowerCase()) && idm.nonce !== undefined ? { ...attr2, nonce: idm.nonce } : attr2;
  const attributes = new ATTR(nonceAttr);
  catt.ownerTag = tag;
  if (budget)
    attributes.getBounded(catt);
  else
    attributes.get(catt);
  const scopedRow = idm.takeScopedRow();
  if (scopedRow)
    catt.setScopedRow(scopedRow);
  const context = CTX.withBudget(tag, ctx, budget, signal);
  const html = await context.get(catt);
  return {
    ctx: html,
    oz: catt.OZ.set(catt),
    id: catt.id
  };
}
setNestedDOMRenderer((node, parentId, budget, signal) => renderDomWithBudget(node, parentId, budget, signal));
setContentRenderer(async (value, parentId) => {
  const { ctx, catt } = await processCTXStateful(value, parentId);
  return {
    html: ctx,
    commit: () => Wizard.RPS(catt.OZ).then(() => {
      return;
    })
  };
});

// src/yvee/rendering/head/elements.ts
async function renderHeadElements(elements, owner, idSeed, nonce, budget, signal) {
  const idm = new Idm(idSeed, 0, nonce);
  const rendered = new OZ;
  const markup = [];
  let id;
  for (const element of elements) {
    signal?.throwIfAborted();
    const owned = await addHeadOwner(element, owner, signal);
    signal?.throwIfAborted();
    const node = await renderDomWithBudget(owned, idm, budget, signal);
    markup.push(node.ctx);
    rendered.push(node.oz);
    id = node.id ?? id;
  }
  return { ctx: markup.join(""), oz: rendered, id };
}
async function addHeadOwner(value, owner, signal) {
  signal?.throwIfAborted();
  const resolved = await Promise.resolve(value);
  signal?.throwIfAborted();
  if (Array.isArray(resolved)) {
    const children = [];
    for (const child of resolved) {
      signal?.throwIfAborted();
      children.push(await addHeadOwner(child, owner, signal));
    }
    return children;
  }
  if (!(resolved instanceof DOM))
    return resolved;
  const children = [];
  for (const child of resolved.ctx) {
    signal?.throwIfAborted();
    children.push(await addHeadOwner(child, owner, signal));
  }
  const attr = resolved.tag ? { ...resolved.attr, "data-yv": owner } : resolved.attr;
  return new DOM(resolved.tag, attr, children);
}

// src/yvee/rendering/head/stylesheets.ts
function waitForStylesheets(links) {
  const pending = new Set;
  const ready = Promise.all(links.map((link) => new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled)
        return;
      settled = true;
      pending.delete(finish);
      window.clearTimeout(timeout);
      link.removeEventListener("load", finish);
      link.removeEventListener("error", finish);
      resolve();
    };
    const timeout = window.setTimeout(finish, 8000);
    pending.add(finish);
    link.addEventListener("load", finish, { once: true });
    link.addEventListener("error", finish, { once: true });
  }))).then(() => {
    return;
  });
  return {
    ready,
    cancel() {
      for (const finish of [...pending])
        finish();
    }
  };
}

// src/yvee/rendering/head/seo.ts
async function resolveHeadSeo(config) {
  const allElements = asArray2(config.elements);
  const defaultElementCount = Math.min(config.seoDefaultElementCount ?? 0, allElements.length);
  const defaultElements = [];
  const routeElements = [];
  const defaults = [...asArray2(config.seo).slice(0, config.seoDefaultCount ?? 0)];
  const routeContributions = [...asArray2(config.seo).slice(config.seoDefaultCount ?? 0)];
  for (const [index, element] of allElements.entries()) {
    const target = index < defaultElementCount ? defaultElements : routeElements;
    const contributions = index < defaultElementCount ? defaults : routeContributions;
    target.push(...await collect(element, contributions));
  }
  const elements = [...defaultElements, ...routeElements];
  const contributions = [...defaults, ...routeContributions];
  const defaultsValue = {};
  const routeValue = {};
  const defaultOrdinaryTitle = defaultElements.some((element) => hasTag2(element, "title"));
  const defaultOrdinaryDescription = defaultElements.some((element) => hasDescription(element));
  const routeOrdinaryTitle = routeElements.some((element) => hasTag2(element, "title"));
  const routeOrdinaryDescription = routeElements.some((element) => hasDescription(element));
  for (const contribution of defaults)
    Object.assign(defaultsValue, withoutOrdinaryOverrides(readMarker(contribution), defaultOrdinaryTitle, defaultOrdinaryDescription));
  for (const contribution of routeContributions)
    Object.assign(routeValue, withoutOrdinaryOverrides(readMarker(contribution), routeOrdinaryTitle, routeOrdinaryDescription));
  const effectiveDefaults = { ...defaultsValue };
  if (routeOrdinaryTitle)
    delete effectiveDefaults.title;
  if (routeOrdinaryDescription)
    delete effectiveDefaults.description;
  const values = {
    ...effectiveDefaults,
    ...routeOrdinaryDescription ? { description: ordinaryDescription(routeElements) ?? routeValue.description } : {},
    ...routeValue
  };
  const managed = [];
  if (values.canonical)
    managed.push(new DOM("link", { rel: "canonical", href: values.canonical }, []));
  if (values.canonical)
    managed.push(meta("og:url", values.canonical));
  if (values.image) {
    managed.push(meta("og:image", values.image));
    managed.push(meta("twitter:card", "summary_large_image"));
  }
  if (values.title)
    managed.push(meta("og:title", values.title));
  if (values.description)
    managed.push(meta("og:description", values.description));
  if (values.index === false)
    managed.push(meta("robots", "noindex"));
  else if (values.index === true)
    managed.push(meta("robots", "index,follow"));
  const outputElements = [
    ...defaultElements.flatMap((element) => stripManaged(element, values, routeOrdinaryTitle || routeValue.title !== undefined, routeOrdinaryDescription || routeValue.description !== undefined)),
    ...routeElements.flatMap((element) => stripManaged(element, values, false, false, routeOrdinaryTitle, routeOrdinaryDescription)),
    ...managed
  ];
  const effectiveDOMTitle = routeOrdinaryTitle || defaultOrdinaryTitle && routeValue.title === undefined;
  const effectiveDOMDescription = routeOrdinaryDescription || defaultOrdinaryDescription && routeValue.description === undefined;
  const title = routeOrdinaryTitle ? undefined : defaultOrdinaryTitle && routeValue.title === undefined ? undefined : effectiveDOMTitle ? undefined : config.seoTitleOrigin === "page" ? config.title : routeValue.title ?? config.title ?? values.title;
  const description = routeOrdinaryDescription ? undefined : defaultOrdinaryDescription && routeValue.description === undefined ? undefined : effectiveDOMDescription ? undefined : config.seoDescriptionOrigin === "page" ? config.description : routeValue.description ?? config.description ?? values.description;
  const ordinaryMeta = asArray2(config.meta).filter((item) => !managedMetaKeyFor(item.name, values));
  const ordinaryLinks = asArray2(config.link).filter((item) => !(values.canonical && String(item.rel).toLowerCase() === "canonical"));
  const { seo: _seo, title: _title, description: _description, ...base } = config;
  return {
    ...base,
    ...title === undefined ? {} : { title },
    ...description === undefined ? {} : { description },
    meta: ordinaryMeta,
    link: ordinaryLinks,
    elements: outputElements
  };
}
async function collect(value, contributions) {
  const resolved = await Promise.resolve(value);
  if (Array.isArray(resolved)) {
    const result = [];
    for (const child of resolved)
      result.push(...await collect(child, contributions));
    return result;
  }
  if (!(resolved instanceof DOM))
    return [];
  if (resolved.tag.toLowerCase() === "yv-seo") {
    contributions.push(resolved);
    return [];
  }
  const children = [];
  for (const child of resolved.ctx) {
    if (child instanceof DOM || Array.isArray(child) || isPromise(child)) {
      children.push(...await collect(child, contributions));
    } else
      children.push(child);
  }
  return [new DOM(resolved.tag, resolved.attr, children)];
}
function readMarker(marker) {
  const attrs = marker.attr;
  return {
    ...typeof attrs["data-title"] === "string" ? { title: attrs["data-title"] } : {},
    ...typeof attrs["data-description"] === "string" ? { description: attrs["data-description"] } : {},
    ...typeof attrs["data-canonical"] === "string" ? { canonical: attrs["data-canonical"] } : {},
    ...typeof attrs["data-image"] === "string" ? { image: attrs["data-image"] } : {},
    ...typeof attrs["data-index"] === "boolean" ? { index: attrs["data-index"] } : {}
  };
}
function meta(name, content) {
  const key = name.startsWith("og:") ? "property" : "name";
  return new DOM("meta", { [key]: name, content }, []);
}
function hasTag2(element, tag) {
  return element.tag.toLowerCase() === tag || element.ctx.some((child) => child instanceof DOM ? hasTag2(child, tag) : Array.isArray(child) && child.some((nested) => nested instanceof DOM && hasTag2(nested, tag)));
}
function hasDescription(element) {
  const attrs = element.attr;
  if (element.tag.toLowerCase() === "meta" && String(attrs.name ?? "").toLowerCase() === "description")
    return true;
  return element.ctx.some((child) => child instanceof DOM ? hasDescription(child) : Array.isArray(child) && child.some((nested) => nested instanceof DOM && hasDescription(nested)));
}
function stripManaged(element, values, removeTitle = false, removeDescription = false, preserveTitle = false, preserveDescription = false) {
  const attrs = element.attr;
  if (preserveTitle && element.tag.toLowerCase() === "title")
    return [element];
  if (preserveDescription && element.tag.toLowerCase() === "meta" && String(attrs.name ?? "").toLowerCase() === "description")
    return [element];
  if (removeTitle && element.tag.toLowerCase() === "title")
    return [];
  if (removeDescription && element.tag.toLowerCase() === "meta" && String(attrs.name ?? "").toLowerCase() === "description")
    return [];
  if (isManagedElement(element, values))
    return [];
  const children = [];
  for (const child of element.ctx) {
    if (child instanceof DOM)
      children.push(...stripManaged(child, values, removeTitle, removeDescription, preserveTitle, preserveDescription));
    else if (Array.isArray(child)) {
      const nested = [];
      for (const value of child)
        nested.push(...value instanceof DOM ? stripManaged(value, values, removeTitle, removeDescription, preserveTitle, preserveDescription) : [value]);
      children.push(nested);
    } else
      children.push(child);
  }
  return [new DOM(element.tag, element.attr, children)];
}
function ordinaryDescription(elements) {
  for (const element of elements) {
    const attrs = element.attr;
    if (element.tag.toLowerCase() === "meta" && String(attrs.name ?? "").toLowerCase() === "description" && typeof attrs.content === "string")
      return attrs.content;
    for (const child of element.ctx) {
      if (child instanceof DOM) {
        const value = ordinaryDescription([child]);
        if (value !== undefined)
          return value;
      }
    }
  }
  return;
}
function withoutOrdinaryOverrides(value, title, description) {
  const result = { ...value };
  if (title)
    delete result.title;
  if (description)
    delete result.description;
  return result;
}
function isManagedElement(element, values) {
  const attrs = element.attr;
  return element.tag.toLowerCase() === "meta" && managedMetaKeyFor(attrs.name ?? attrs.property, values) || element.tag.toLowerCase() === "link" && values.canonical !== undefined && String(attrs.rel).toLowerCase() === "canonical";
}
function managedMetaKeyFor(value, seo) {
  const key = String(value).toLowerCase();
  if (key === "description" || key === "og:description")
    return seo.description !== undefined;
  if (key === "robots")
    return seo.index !== undefined;
  if (key === "og:url")
    return seo.canonical !== undefined;
  if (key === "og:image" || key === "twitter:card")
    return seo.image !== undefined;
  if (key === "og:title")
    return seo.title !== undefined;
  return false;
}
function asArray2(value) {
  return value === undefined ? [] : Array.isArray(value) ? value : [value];
}
function isPromise(value) {
  return typeof value === "object" && value !== null && "then" in value && typeof value.then === "function";
}

// src/yvee/rendering/head/browser.ts
var activeTitleOwner;
function applyHead(config, owner, options = {}) {
  if (typeof document === "undefined") {
    return Object.assign(() => {}, {
      ready: Promise.resolve(),
      async activate() {},
      cancel() {}
    });
  }
  const previousTitleNode = () => Array.from(document.head.querySelectorAll("title")).at(-1);
  const titleOwner = {
    previousTitle: document.title,
    previousOwner: activeTitleOwner,
    previousTitleNode: previousTitleNode()
  };
  let title = config.title ?? "";
  const nodes = [];
  const stagedCssAttributes = new Map;
  let dynamicTitle;
  let renderedHead;
  const stylesheetWaits = [];
  let activated = !options.deferTitle;
  let titleManaged = false;
  let cancelled = false;
  const claimTitle = (captureCurrent = true) => {
    if (!titleManaged) {
      if (captureCurrent) {
        titleOwner.previousTitle = document.title;
        titleOwner.previousTitleNode = previousTitleNode();
        titleOwner.previousOwner = activeTitleOwner;
      }
    }
    titleManaged = true;
    activeTitleOwner = titleOwner;
  };
  const installTitle = (node) => {
    const titles = Array.from(document.head.querySelectorAll("title"));
    titles.forEach((existing) => {
      if (existing !== node && existing.dataset.yv === owner)
        existing.remove();
    });
    node.dataset.yv = owner;
    document.head.insertBefore(node, document.head.querySelector("title"));
    if (!nodes.includes(node))
      nodes.push(node);
    dynamicTitle = node;
  };
  const stageStyle = (node) => {
    if (activated)
      return;
    stagedCssAttributes.set(node, node.getAttribute("media"));
    node.setAttribute("media", "not all");
  };
  const trackStylesheet = (link) => {
    stylesheetWaits.push(waitForStylesheets([link]));
  };
  if (activated && config.title !== undefined) {
    claimTitle(false);
  }
  const append = (tag, attrs, before) => {
    if (tag === "script" && typeof attrs.src === "string") {
      const src = new URL(attrs.src, document.baseURI).href;
      const type = String(attrs.type ?? "").toLowerCase();
      const existing = Array.from(document.head.querySelectorAll("script[src]")).find((script) => script.src === src && script.type.toLowerCase() === type);
      if (existing)
        return;
    }
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (key === "body" || value === undefined)
        continue;
      validateAttribute(key, value);
      if (typeof value === "boolean")
        node.toggleAttribute(key, value);
      else
        node.setAttribute(key, String(value));
    }
    if (tag === "style" || tag === "link" && String(attrs.rel ?? "").toLowerCase() === "stylesheet") {
      stageStyle(node);
    }
    if (tag === "link" && String(attrs.rel ?? "").toLowerCase() === "stylesheet") {
      trackStylesheet(node);
    }
    if ((tag === "script" || tag === "style") && options.nonce !== undefined)
      node.setAttribute("nonce", options.nonce);
    node.dataset.yv = owner;
    if (tag === "script" && attrs.body)
      node.textContent = inlineContent("script", attrs.body);
    document.head.insertBefore(node, before ?? null);
    nodes.push(node);
  };
  const ownerIdSeed = options.idSeed ?? `${owner}:h`;
  const ready = (async () => {
    config = await resolveHeadSeo(config);
    config = resolveHeadAssets(config);
    title = config.title ?? "";
    if (!options.keepExisting)
      removeHeadElements(owner);
    if (activated && config.title !== undefined) {
      const titleNode = document.createElement("title");
      titleNode.textContent = title;
      installTitle(titleNode);
    }
    const base = config.base?.at(-1);
    if (base) {
      document.head.querySelectorAll("base").forEach((node) => {
        if (node.getAttribute("data-yv") === owner)
          node.remove();
      });
      append("base", base, document.head.querySelector("base"));
    }
    if (config.description) {
      append("meta", { name: "description", content: config.description });
    }
    for (const meta of config.meta ?? [])
      append("meta", meta);
    for (const link of config.link ?? [])
      append("link", link);
    const cssHrefs = asArray(config.css);
    for (const href of cssHrefs) {
      append("link", { rel: "stylesheet", href });
    }
    for (const script of config.script ?? [])
      append("script", script);
    const scripts = asArray(config.js);
    for (const src of scripts)
      append("script", { src });
    if (config.style) {
      const style = document.createElement("style");
      style.textContent = inlineContent("style", config.style);
      stageStyle(style);
      if (options.nonce !== undefined)
        style.setAttribute("nonce", options.nonce);
      style.dataset.yv = owner;
      document.head.append(style);
      nodes.push(style);
    }
    if (config.elements?.length) {
      renderedHead = await renderHeadElements(config.elements, owner, ownerIdSeed, options.nonce);
      if (cancelled)
        return;
      const template = document.createElement("template");
      template.innerHTML = renderedHead.ctx;
      const children = Array.from(template.content.children);
      for (const child of children) {
        if (child instanceof HTMLStyleElement || child instanceof HTMLLinkElement && child.rel.toLowerCase() === "stylesheet") {
          stageStyle(child);
        }
        if (child instanceof HTMLLinkElement && child.rel.toLowerCase() === "stylesheet") {
          trackStylesheet(child);
        }
        if (child instanceof HTMLTitleElement) {
          dynamicTitle = child;
          if (options.deferTitle)
            continue;
          claimTitle();
          installTitle(child);
          continue;
        }
        document.head.append(child);
        nodes.push(child);
      }
    }
    await Promise.all(stylesheetWaits.map((wait) => wait.ready));
    if (activated && renderedHead)
      await Wizard.RPS(renderedHead.oz, () => !cancelled && activated);
  })();
  const cleanup = () => {
    if (cancelled)
      return;
    cancelled = true;
    try {
      stylesheetWaits.forEach((wait) => wait.cancel());
      if (activated && renderedHead)
        Wizard.resetScope(ownerIdSeed);
    } finally {
      const managedTitle = dynamicTitle?.textContent ?? title;
      const shouldRestoreTitle = titleManaged && activeTitleOwner === titleOwner && document.title === managedTitle;
      nodes.forEach((node) => node.remove());
      dynamicTitle?.remove();
      if (shouldRestoreTitle) {
        if (!titleOwner.previousTitleNode?.isConnected)
          document.title = titleOwner.previousTitle;
        activeTitleOwner = titleOwner.previousOwner;
      } else if (titleManaged && activeTitleOwner) {
        let descendant = activeTitleOwner;
        while (descendant.previousOwner) {
          if (descendant.previousOwner === titleOwner) {
            descendant.previousTitle = titleOwner.previousTitle;
            descendant.previousOwner = titleOwner.previousOwner;
            break;
          }
          descendant = descendant.previousOwner;
        }
      }
    }
  };
  cleanup.ready = ready.catch((error) => {
    cleanup();
    throw error;
  });
  cleanup.activate = async () => {
    if (cancelled || activated)
      return;
    activated = true;
    for (const [node, media] of stagedCssAttributes) {
      if (media === null)
        node.removeAttribute("media");
      else
        node.setAttribute("media", media);
    }
    stagedCssAttributes.clear();
    if (dynamicTitle) {
      claimTitle();
      installTitle(dynamicTitle);
    } else if (config.title !== undefined) {
      claimTitle();
      const titleNode = document.createElement("title");
      titleNode.textContent = title;
      installTitle(titleNode);
    }
    if (renderedHead)
      await Wizard.RPS(renderedHead.oz, () => !cancelled && activated);
  };
  cleanup.cancel = () => stylesheetWaits.forEach((wait) => wait.cancel());
  return cleanup;
}
function removeHeadElements(owner) {
  if (typeof document === "undefined")
    return;
  document.head.querySelectorAll("[data-yv]").forEach((node) => {
    if (node.getAttribute("data-yv") !== owner)
      return;
    if (node instanceof HTMLScriptElement && node.hasAttribute("src")) {
      node.removeAttribute("data-yv");
      return;
    }
    node.remove();
  });
}

// src/yvee/client/mount.tsx
async function mountRoot({ element, id, className, root, layout, hydrate = true, nonce, isCurrent }) {
  const content = layout ? await layout(root) : root;
  const tree = content instanceof DOM ? content : /* @__PURE__ */ jsxDEV("main", {
    class: className,
    children: content
  }, undefined, false, undefined, this);
  const rendered = await renderDom(tree, new Idm(element.id || id, 0, nonce));
  if (isCurrent && !isCurrent())
    return;
  const template = document.createElement("template");
  template.innerHTML = rendered.ctx;
  if (!hydrate || element.innerHTML !== template.innerHTML) {
    element.innerHTML = rendered.ctx;
  }
  await Wizard.RPS(rendered.oz, isCurrent);
}

// src/yvee/routing/path.ts
var normalizePath = (input) => {
  const raw = input.split(/[?#]/, 1)[0] || "/";
  const absolute = raw.startsWith("/") ? raw : `/${raw}`;
  const compact = absolute.replace(/\/{2,}/g, "/");
  return compact.length > 1 ? compact.replace(/\/+$/, "") : "/";
};
var decodeHash = (hash) => {
  try {
    return decodeURIComponent(hash.startsWith("#") ? hash.slice(1) : hash);
  } catch {
    return;
  }
};
var toURL = (input) => {
  const base = typeof window === "undefined" ? "http://localhost" : window.location.href;
  const url = input instanceof URL ? input : new URL(input, base);
  return {
    path: normalizePath(url.pathname),
    search: url.search,
    hash: url.hash,
    params: url.searchParams
  };
};
var urlKey = (url) => `${url.path}${url.search}${url.hash}`;

// src/yvee/client/navigation.ts
class NavigationEvents {
  options;
  previousScrollRestoration;
  started = false;
  handlePop = (event) => this.options.onPop(toURL(location.href), event.state);
  handleClick = (event) => {
    if (!this.isEligibleClick(event))
      return;
    const anchor = event.target.closest("a");
    if (!anchor)
      return;
    const root = this.options.root?.();
    if (root && anchor.closest("[data-app]") !== root)
      return;
    const target = new URL(anchor.href, location.href);
    if (target.origin !== location.origin || !this.isWithinBase(target.pathname))
      return;
    event.preventDefault();
    this.options.navigate(`${target.pathname}${target.search}${target.hash}`);
  };
  constructor(options) {
    this.options = options;
  }
  start() {
    if (this.started)
      return;
    this.started = true;
    if (this.options.history !== false) {
      this.previousScrollRestoration = history.scrollRestoration;
      history.scrollRestoration = "manual";
      window.addEventListener("popstate", this.handlePop);
    }
    document.addEventListener("click", this.handleClick);
  }
  stop() {
    if (!this.started)
      return;
    this.started = false;
    if (typeof window !== "undefined")
      window.removeEventListener("popstate", this.handlePop);
    if (typeof document !== "undefined")
      document.removeEventListener("click", this.handleClick);
    if (this.previousScrollRestoration !== undefined) {
      history.scrollRestoration = this.previousScrollRestoration;
      this.previousScrollRestoration = undefined;
    }
  }
  isEligibleClick(event) {
    if (event.defaultPrevented || event.button !== 0)
      return false;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return false;
    if (!(event.target instanceof Element))
      return false;
    const anchor = event.target.closest("a");
    return Boolean(anchor && !anchor.target && !anchor.hasAttribute("download"));
  }
  isWithinBase(pathname) {
    const base = this.options.base === "/" ? "/" : `${this.options.base.replace(/\/$/, "")}/`;
    return base === "/" || pathname === base.slice(0, -1) || pathname.startsWith(base);
  }
}

// src/yvee/platform/env.ts
var isClient = typeof window !== "undefined";

// src/yvee/guards/guards.ts
var routeGuards = new WeakMap;
var guardsFor = (controller) => routeGuards.get(controller) ?? [];
function appendQuery(to, name, value) {
  const hashIndex = to.indexOf("#");
  const head = hashIndex === -1 ? to : to.slice(0, hashIndex);
  const hash = hashIndex === -1 ? "" : to.slice(hashIndex);
  const encoded = `${name}=${encodeURIComponent(value)}`;
  const queryIndex = head.indexOf("?");
  if (queryIndex === -1)
    return `${head}?${encoded}${hash}`;
  const pathname = head.slice(0, queryIndex);
  const query = head.slice(queryIndex + 1);
  const separator = !query || query.endsWith("&") ? "" : "&";
  return `${pathname}?${query}${separator}${encoded}${hash}`;
}
function resolveDecision(result, url) {
  if (result.kind !== "redirect" || result.returnTo === undefined || result.returnTo === false) {
    return result;
  }
  const { returnTo, ...redirect } = result;
  return {
    ...redirect,
    to: appendQuery(result.to, "returnTo", returnTo === true ? urlKey(url) : returnTo)
  };
}
async function checkGuards(guards, context) {
  const guarded = {
    ...context,
    server: context.server ?? !isClient
  };
  for (const guard of guards) {
    guarded.signal.throwIfAborted();
    const result = await guard(guarded);
    guarded.signal.throwIfAborted();
    if (result && result.kind !== "allow")
      return resolveDecision(result, guarded.url);
  }
  return { kind: "allow" };
}
function checkRegionGuards(guards, context) {
  return checkGuards(guards, context);
}
// src/yvee/client/regions.ts
var moduleCache = new WeakMap;
var stylesheetHints = new WeakMap;
function hasRegions(page) {
  return Boolean(page?.regions && Object.keys(page.regions).length && page.regionParam);
}
function defaultRegionId(page) {
  if (!page.regions)
    return;
  if (page.defaultRegion && page.regions[page.defaultRegion]) {
    return page.defaultRegion;
  }
  return Object.keys(page.regions)[0];
}
function resolveRegionId(page, url) {
  if (!page.regions || !page.regionParam)
    return;
  const requested = url.params.get(page.regionParam);
  if (requested && page.regions[requested])
    return { id: requested };
  if (requested) {
    const fallback = defaultRegionId(page);
    return fallback === undefined ? { unknown: requested } : { unknown: requested, id: fallback };
  }
  const id = defaultRegionId(page);
  return id === undefined ? undefined : { id };
}
function regionModule(page, id) {
  const loader = page.regions?.[id];
  if (!loader)
    return Promise.reject(new Error(`Unknown Yvee region: ${id}`));
  let cache = moduleCache.get(page);
  if (!cache) {
    cache = new Map;
    moduleCache.set(page, cache);
  }
  let entry = cache.get(id);
  if (!entry) {
    let pending;
    pending = Promise.resolve().then(loader).catch((error) => {
      if (cache.get(id) === pending)
        cache.delete(id);
      throw error;
    });
    entry = pending;
    cache.set(id, entry);
  }
  return entry;
}
async function regionHead(page, module) {
  const head = module.head;
  if (head === undefined)
    return;
  const value = typeof head === "function" ? await head({ page }) : await head;
  if (value === undefined || value === null)
    return;
  return normalizeHeadValue(value);
}
var keepAliveMemory = new WeakMap;
var DEFAULT_KEEP_ALIVE = 5;
var noCache = {
  get: () => {
    return;
  },
  set: () => {}
};
function keepAliveBound(page) {
  const value = page.keepAlive;
  if (value === undefined)
    return 0;
  const bound = value === true ? DEFAULT_KEEP_ALIVE : value;
  return Number.isFinite(bound) && bound > 0 ? Math.floor(bound) : 0;
}
function regionCache(page, region) {
  const bound = keepAliveBound(page);
  if (!bound)
    return noCache;
  let entries = keepAliveMemory.get(page);
  if (!entries) {
    entries = new Map;
    keepAliveMemory.set(page, entries);
  }
  const store = entries;
  return {
    get: () => store.get(region),
    set: (value) => {
      store.delete(region);
      store.set(region, value);
      while (store.size > bound) {
        const oldest = store.keys().next();
        if (oldest.done)
          break;
        store.delete(oldest.value);
      }
    }
  };
}
function clearRegionCache(page) {
  keepAliveMemory.delete(page);
}
var scrollMemory = new WeakMap;
function scrollContainers(root) {
  if (!root || typeof root.querySelectorAll !== "function")
    return [];
  try {
    return Array.from(root.querySelectorAll("[data-scroll-key]"));
  } catch {
    return [];
  }
}
function scrollKey(container) {
  const key = typeof container.getAttribute === "function" ? container.getAttribute("data-scroll-key") : null;
  return key ? key : undefined;
}
function captureRegionScroll(page, region, root = defaultScrollRoot()) {
  const containers = scrollContainers(root);
  if (!containers.length)
    return;
  let regions = scrollMemory.get(page);
  if (!regions) {
    regions = new Map;
    scrollMemory.set(page, regions);
  }
  let entry = regions.get(region);
  if (!entry) {
    entry = new Map;
    regions.set(region, entry);
  }
  for (const container of containers) {
    const key = scrollKey(container);
    if (!key)
      continue;
    entry.set(key, { top: container.scrollTop, left: container.scrollLeft });
  }
}
function restoreRegionScroll(page, region, root = defaultScrollRoot()) {
  const stored = scrollMemory.get(page)?.get(region);
  if (!stored || stored.size === 0)
    return false;
  let restored = false;
  for (const container of scrollContainers(root)) {
    const key = scrollKey(container);
    if (!key)
      continue;
    const position = stored.get(key);
    if (!position)
      continue;
    container.scrollTop = position.top;
    container.scrollLeft = position.left;
    restored = true;
  }
  return restored;
}
function defaultScrollRoot() {
  return typeof document === "undefined" ? undefined : document;
}
function sameRegionSearch(a, b, regionParam) {
  const left = searchPairs(a, regionParam);
  const right = searchPairs(b, regionParam);
  return left.length === right.length && left.every(([key, value], index) => key === right[index][0] && value === right[index][1]);
}
function canonicalRegionURL(page, url) {
  if (!page.regions || !page.regionParam)
    return;
  const requested = url.params.get(page.regionParam);
  if (!requested || page.regions[requested])
    return;
  const id = defaultRegionId(page);
  if (!id)
    return;
  const params = new URLSearchParams(url.params);
  params.set(page.regionParam, id);
  const search = params.toString();
  return { ...url, search: search ? `?${search}` : "", params };
}
var MEMORY_PREFIX = "yvee:region";
var remembered = new Map;
function regionMemoryKey(path) {
  return `${MEMORY_PREFIX}:${path}`;
}
function rememberRegion(page, url, id) {
  if (!page.rememberRegion || !page.regions || !page.regionParam)
    return;
  if (!page.regions[id])
    return;
  const record = {
    regionParam: page.regionParam,
    id,
    regionIds: Object.keys(page.regions)
  };
  remembered.set(url.path, record);
  const storage = memoryStorage();
  if (!storage)
    return;
  try {
    storage.setItem(regionMemoryKey(url.path), JSON.stringify(record));
  } catch {}
}
function recallRegion(path) {
  const record = remembered.get(path) ?? storedRegion(path);
  if (!record)
    return;
  if (!record.regionIds.includes(record.id)) {
    clearRegionMemory(path);
    return;
  }
  remembered.set(path, record);
  return record;
}
function clearRegionMemory(path) {
  const storage = memoryStorage();
  if (path !== undefined) {
    remembered.delete(path);
    if (!storage)
      return;
    try {
      storage.removeItem(regionMemoryKey(path));
    } catch {}
    return;
  }
  remembered.clear();
  if (!storage)
    return;
  try {
    for (let index = storage.length - 1;index >= 0; index--) {
      const key = storage.key(index);
      if (key?.startsWith(`${MEMORY_PREFIX}:`))
        storage.removeItem(key);
    }
  } catch {}
}
function memoryStorage() {
  try {
    return typeof sessionStorage === "undefined" ? undefined : sessionStorage;
  } catch {
    return;
  }
}
function storedRegion(path) {
  const storage = memoryStorage();
  if (!storage)
    return;
  try {
    return parseRegion(storage.getItem(regionMemoryKey(path)));
  } catch {
    return;
  }
}
function parseRegion(raw) {
  if (!raw)
    return;
  try {
    const value = JSON.parse(raw);
    if (!value.regionParam || !value.id)
      return;
    if (!Array.isArray(value.regionIds))
      return;
    if (!value.regionIds.every((id) => typeof id === "string"))
      return;
    return { regionParam: value.regionParam, id: value.id, regionIds: value.regionIds };
  } catch {
    return;
  }
}
function searchPairs(url, regionParam) {
  const pairs = [];
  for (const [key, value] of url.params) {
    if (key !== regionParam)
      pairs.push([key, value]);
  }
  pairs.sort(([ak, av], [bk, bv]) => ak === bk ? av < bv ? -1 : av > bv ? 1 : 0 : ak < bk ? -1 : 1);
  return pairs;
}

// src/yvee/client/runtime/history.ts
class RouteHistory {
  options;
  displayedEntry;
  nextEntryId = 0;
  scrollPositions = new Map;
  constructor(options) {
    this.options = options;
  }
  pop(url, state) {
    this.captureDisplayedScroll();
    const key = urlKey(url);
    const scroll = this.scrollPositions.get(this.entryKey(state) ?? "") ?? getScrollPosition(state) ?? this.scrollPositions.get(key);
    if (scroll)
      this.rememberScroll(key, scroll);
    return scroll;
  }
  initialize(url) {
    this.trackDisplayedEntry();
    this.rememberScroll(urlKey(url), getScrollPosition(history.state) ?? getCurrentScroll());
  }
  getScroll(key) {
    return this.scrollPositions.get(key);
  }
  beginTransition() {
    this.displayedEntry = undefined;
  }
  reset() {
    this.displayedEntry = undefined;
    this.scrollPositions.clear();
  }
  restoreAddress(url) {
    if (this.options.enabled && location.protocol !== "file:") {
      history.replaceState(history.state, "", urlKey(url));
    }
  }
  write(url, state, replace = false, savedScroll) {
    if (!this.options.enabled || location.protocol === "file:")
      return;
    const method = replace ? "replaceState" : "pushState";
    const scroll = savedScroll ?? (replace ? getCurrentScroll() : { x: 0, y: 0 });
    history[method]({ ...state, path: urlKey(url), scroll, yveeScrollEntry: this.newEntryKey() }, "", urlKey(url));
  }
  newEntryKey() {
    return `yv:${this.options.id}:${Date.now()}:${++this.nextEntryId}`;
  }
  entryKey(state) {
    if (state && typeof state === "object" && "yveeScrollEntry" in state && typeof state.yveeScrollEntry === "string")
      return state.yveeScrollEntry;
    return;
  }
  trackDisplayedEntry() {
    const usesHistory = this.options.enabled && location.protocol !== "file:";
    const existing = usesHistory ? this.entryKey(history.state) : undefined;
    this.displayedEntry = existing ?? this.newEntryKey();
    if (usesHistory && !existing) {
      history.replaceState({ ...history.state, yveeScrollEntry: this.displayedEntry }, "");
    }
  }
  captureDisplayedScroll() {
    const currentURL = this.options.currentURL();
    if (!currentURL || !this.displayedEntry)
      return;
    const position = getCurrentScroll();
    this.rememberScroll(this.displayedEntry, position);
    this.rememberScroll(urlKey(currentURL), position);
    this.displayedEntry = undefined;
    return position;
  }
  saveCurrentScroll() {
    const scroll = this.captureDisplayedScroll();
    if (!scroll || !this.options.enabled || location.protocol === "file:")
      return;
    history.replaceState({ ...history.state, path: urlKey(this.options.currentURL()), scroll }, "");
  }
  rememberScroll(key, position) {
    this.scrollPositions.delete(key);
    this.scrollPositions.set(key, position);
    if (this.scrollPositions.size > 100) {
      const oldest = this.scrollPositions.keys().next().value;
      if (oldest)
        this.scrollPositions.delete(oldest);
    }
  }
  replaceAddressIfNeeded(url) {
    if (!this.options.enabled || location.protocol === "file:")
      return;
    if (urlKey(url) === `${location.pathname}${location.search}${location.hash}`)
      return;
    history.replaceState(history.state, "", urlKey(url));
  }
}
function getCurrentScroll() {
  return { x: window.scrollX, y: window.scrollY };
}
function getScrollPosition(state) {
  if (!state || typeof state !== "object" || !("scroll" in state))
    return;
  const scroll = state.scroll;
  if (!scroll || typeof scroll !== "object" || !("x" in scroll) || !("y" in scroll))
    return;
  if (typeof scroll.x !== "number" || typeof scroll.y !== "number")
    return;
  return { x: scroll.x, y: scroll.y };
}

// src/yvee/client/runtime/scroll.ts
class RouteScroll {
  options;
  constructor(options) {
    this.options = options;
  }
  async restoreScroll(position, revision, url) {
    const restored = position ?? this.options.history.getScroll(urlKey(url));
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => {
      if (this.options.isCurrent(revision)) {
        routeScroll(() => {
          if (restored)
            window.scrollTo(restored.x, restored.y);
          else
            window.scrollTo(0, 0);
        });
        this.options.history.trackDisplayedEntry();
      }
      resolve();
    })));
  }
  async scrollToRoute(url, revision) {
    await new Promise((resolve) => requestAnimationFrame(() => resolve()));
    if (!this.options.isCurrent(revision))
      return;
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
function routeScroll(scroll) {
  if (!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
    scroll();
    return;
  }
  const root = document.documentElement;
  const previous = root.style.scrollBehavior;
  root.style.scrollBehavior = "auto";
  try {
    scroll();
  } finally {
    root.style.scrollBehavior = previous;
  }
}

// src/yvee/client/runtime/accessibility.ts
class RouteAccessibility {
  id;
  element;
  status;
  constructor(id, element) {
    this.id = id;
    this.element = element;
  }
  dispose() {
    this.status?.remove();
    this.status = undefined;
  }
  mount() {
    const status = document.createElement("div");
    status.dataset.yveeRouteStatus = this.id;
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    status.setAttribute("aria-atomic", "true");
    Object.assign(status.style, {
      position: "absolute",
      width: "1px",
      height: "1px",
      padding: "0",
      margin: "-1px",
      overflow: "hidden",
      clip: "rect(0, 0, 0, 0)",
      whiteSpace: "nowrap",
      border: "0"
    });
    document.body.append(status);
    this.status = status;
  }
  focusFragment(url, isCurrent) {
    if (!isCurrent() || !url.hash)
      return;
    const element = this.element();
    if (!element)
      return;
    const hash = decodeHash(url.hash);
    if (hash === undefined)
      return;
    const target = document.getElementById(hash);
    if (!target || !(element === target || element.contains(target)) || !target.hasAttribute("tabindex"))
      return;
    target.focus({ preventScroll: true });
  }
  commit(url, isCurrent) {
    const element = this.element();
    if (!isCurrent() || !element)
      return;
    const hash = url.hash ? decodeHash(url.hash) : undefined;
    const hashTarget = hash === undefined ? null : document.getElementById(hash);
    const target = hashTarget && (element === hashTarget || element.contains(hashTarget)) ? hashTarget : (element.matches("[data-yvee-focus]") ? element : null) ?? element.querySelector("[data-yvee-focus]") ?? (element.matches("h1") ? element : null) ?? element.querySelector("h1") ?? (element.tagName === "BODY" ? null : element);
    if (target) {
      const addedTabIndex = !target.hasAttribute("tabindex");
      if (addedTabIndex)
        target.setAttribute("tabindex", "-1");
      target.focus({ preventScroll: true });
      if (addedTabIndex) {
        if (document.activeElement === target) {
          target.addEventListener("blur", () => {
            if (target.getAttribute("tabindex") === "-1")
              target.removeAttribute("tabindex");
          }, { once: true });
        } else if (target.getAttribute("tabindex") === "-1") {
          target.removeAttribute("tabindex");
        }
      }
    }
    const status = this.status;
    if (!status)
      return;
    status.textContent = "";
    requestAnimationFrame(() => {
      if (isCurrent() && status.isConnected) {
        status.textContent = document.title || target?.textContent?.trim() || url.path;
      }
    });
  }
}

// src/yvee/client/runtime/view.ts
class RouteView {
  options;
  active;
  nonce;
  base;
  regionHead;
  pending = new Set;
  committedHead;
  committedBody;
  constructor(options) {
    this.options = options;
  }
  remember(body, head) {
    this.committedBody = body;
    this.committedHead = head;
  }
  reset() {
    this.committedHead = undefined;
    this.committedBody = undefined;
    this.base = undefined;
    this.regionHead = undefined;
  }
  async setBody(body, revision) {
    this.options.root.value = body;
    try {
      await this.options.root.flush();
    } catch (error) {
      if (this.options.isCurrent(revision) && this.committedBody) {
        this.options.root.value = this.committedBody;
        try {
          await this.options.root.flush();
        } catch (rollback) {
          throw new AggregateError([error, rollback], "Route commit and rollback failed.");
        }
      }
      throw error;
    }
  }
  async activate(nextHead, revision) {
    const outgoing = this.active;
    try {
      await nextHead.activate();
    } catch (error) {
      nextHead();
      if (!this.options.isCurrent(revision))
        throw error;
      try {
        if (this.committedBody) {
          this.options.root.value = this.committedBody;
          await this.options.root.flush();
        }
        if (this.options.isCurrent(revision) && outgoing === undefined && this.active === outgoing && this.committedHead) {
          const restored = this.stage(this.committedHead, revision);
          await restored.ready;
          if (!this.options.isCurrent(revision) || this.active !== outgoing) {
            restored();
            throw error;
          }
          await restored.activate();
          if (!this.options.isCurrent(revision) || this.active !== outgoing) {
            restored();
            throw error;
          }
          this.active = restored;
          this.releasePending(restored);
        }
      } catch (rollback) {
        if (rollback === error)
          throw error;
        throw new AggregateError([error, rollback], "Head commit and rollback failed.");
      }
      throw error;
    }
    if (!this.options.isCurrent(revision)) {
      nextHead();
      return;
    }
    if (this.active === outgoing)
      outgoing?.();
  }
  releasePending(head) {
    this.pending.delete(head);
  }
  releaseActive() {
    const active = this.active;
    this.active = undefined;
    active?.();
  }
  discardPending() {
    const cleanups = [...this.pending];
    this.pending.clear();
    const errors = [];
    for (const cleanup of cleanups) {
      try {
        cleanup();
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length)
      throw new AggregateError(errors, "Pending head cleanup failed.");
  }
  stage(config, revision) {
    const cleanup = applyHead(config, `${this.options.id}-r${revision}`, {
      keepExisting: true,
      deferTitle: true,
      idSeed: `${this.options.id}:h`,
      ...this.nonce === undefined ? {} : { nonce: this.nonce }
    });
    this.pending.add(cleanup);
    return cleanup;
  }
}

// src/yvee/client/runtime/client.ts
class YveeClient {
  options;
  navigation;
  history;
  scroll;
  accessibility;
  view;
  nonce;
  element;
  mounted = false;
  booting = false;
  bootQueue;
  ignoreURLHook = false;
  revision = 0;
  mountEpoch = 0;
  redirects = 0;
  stopPage;
  pendingPages = new Set;
  currentURL;
  activePage;
  regionEpoch = 0;
  pendingNavigation;
  stopURL;
  activeLoad;
  regionGuardRun;
  constructor(options) {
    this.options = options;
    this.history = new RouteHistory({ id: options.id, enabled: options.useHistory, currentURL: () => this.currentURL });
    this.scroll = new RouteScroll({ history: this.history, isCurrent: (revision) => this.mounted && revision === this.revision });
    this.accessibility = new RouteAccessibility(options.id, () => this.element);
    this.view = new RouteView({
      id: options.id,
      root: options.root,
      isCurrent: (revision) => this.mounted && revision === this.revision
    });
    this.navigation = new NavigationEvents({
      base: options.base,
      history: options.useHistory,
      root: () => this.element,
      onPop: (url, state) => this.handlePop(url, state),
      navigate: (path) => this.navigate(path)
    });
  }
  async mount(options = {}) {
    this.unmount();
    const mountRevision = this.revision;
    try {
      return await this.mountAtRevision(options, mountRevision);
    } catch (error) {
      if (mountRevision === this.revision) {
        this.unmount();
        this.options.onError?.(error, this.initialURL());
      }
      throw error;
    }
  }
  async mountAtRevision(options, mountRevision) {
    this.options.onMount?.();
    this.nonce = options.nonce;
    this.view.nonce = options.nonce;
    const mountEpoch = this.mountEpoch;
    const stop = () => {
      if (mountEpoch === this.mountEpoch)
        this.unmount();
    };
    this.element = options.id ? document.getElementById(options.id) ?? undefined : document.body;
    if (!this.element)
      throw new Error(`Yvee mount element not found: ${options.id}`);
    if (!document.body.id)
      document.body.id = options.id ?? this.options.id;
    this.element.dataset.app = this.options.id;
    this.mounted = true;
    this.booting = true;
    this.bootQueue = undefined;
    this.navigation.start();
    this.options.onLoading(true);
    const firstPage = await this.resolveInitialPage(this.initialURL());
    if (!this.mounted || mountRevision !== this.revision) {
      if (firstPage.kind === "ready")
        firstPage.dispose?.();
      return stop;
    }
    if (firstPage.kind === "ready") {
      if (firstPage.dispose)
        this.pendingPages.add(firstPage.dispose);
      if (firstPage.failure !== undefined) {
        this.options.onError?.(firstPage.failure, firstPage.url);
      }
      const canonical = firstPage.page ? canonicalRegionURL(firstPage.page, firstPage.url) : undefined;
      if (canonical) {
        firstPage.url = canonical;
        firstPage.page.url = canonical;
        this.history.write(canonical, undefined, true);
      }
      this.options.url.value = firstPage.url;
      this.options.root.value = firstPage.body;
      const baseHead = combineHead(this.options.getHead(), firstPage.baseHead ?? firstPage.head);
      const initialHead = this.view.stage(firstPage.baseHead ? combineHead(baseHead, firstPage.regionHead ?? {}) : combineHead(this.options.getHead(), firstPage.head), mountRevision);
      this.view.base = baseHead;
      this.view.regionHead = firstPage.regionHead;
      this.view.active = initialHead;
      await initialHead.ready;
      if (!this.mounted || mountRevision !== this.revision) {
        initialHead();
        return stop;
      }
      if (this.element === document.body)
        removeHeadElements("root");
      await initialHead.activate();
      this.view.releasePending(initialHead);
      const layout = this.options.getLayout();
      await mountRoot({
        element: this.element,
        id: this.options.id,
        root: this.options.root,
        isCurrent: () => this.mounted && mountRevision === this.revision,
        ...this.nonce === undefined ? {} : { nonce: this.nonce },
        ...options.className ? { className: options.className } : {},
        ...options.hydrate === undefined ? {} : { hydrate: options.hydrate },
        ...layout ? { layout } : {}
      });
      if (!this.mounted || mountRevision !== this.revision)
        return stop;
      this.accessibility.mount();
      this.stopPage = firstPage.dispose;
      this.activePage = firstPage.page;
      if (firstPage.page) {
        rememberRegion(firstPage.page, firstPage.url, firstPage.page.region.value);
      }
      if (firstPage.dispose)
        this.pendingPages.delete(firstPage.dispose);
      this.view.remember(firstPage.body, combineHead(this.options.getHead(), firstPage.head));
      this.currentURL = firstPage.url;
      this.history.initialize(firstPage.url);
    }
    this.options.onLoading(false);
    await this.watchURL();
    if (!this.mounted || mountRevision !== this.revision)
      return stop;
    this.settleBoot();
    return stop;
  }
  navigate(path, state, replace = false) {
    const raw = typeof path === "string" ? toURL(path) : toURL(`${path.path}${path.search}${path.hash}`);
    if (this.booting) {
      this.queueBootNavigation(raw, state, replace);
      return;
    }
    const target = this.rememberedTarget(raw);
    if (urlKey(target) === urlKey(this.options.url.value))
      return;
    if (!this.mounted) {
      this.options.url.value = target;
      return;
    }
    if (this.isHashNavigation(target)) {
      this.navigateHash(target, state, replace);
      return;
    }
    const region = this.regionNavigation(target);
    if (region === "apply") {
      this.navigateRegion(target, state, replace);
      return;
    }
    if (region === "noop")
      return;
    this.history.saveCurrentScroll();
    const targetKey = urlKey(target);
    const savedScroll = replace || target.hash ? undefined : this.history.getScroll(targetKey);
    this.history.write(target, state, replace, savedScroll);
    if (this.options.useHistory && location.protocol !== "file:") {
      this.pendingNavigation = {
        key: targetKey,
        replace,
        ...savedScroll ? { scroll: savedScroll } : {}
      };
    }
    this.options.url.value = target;
  }
  queueBootNavigation(target, state, replace) {
    const bootURL = this.currentURL ?? this.initialURL();
    if (urlKey(target) === urlKey(bootURL)) {
      if (this.bootQueue?.kind !== "pop")
        this.bootQueue = undefined;
      return;
    }
    const queued = {
      kind: "navigate",
      target: urlKey(target),
      replace
    };
    if (state !== undefined)
      queued.state = state;
    this.bootQueue = queued;
  }
  settleBoot() {
    this.booting = false;
    const queued = this.bootQueue;
    this.bootQueue = undefined;
    if (!queued || !this.mounted)
      return;
    if (queued.kind === "pop") {
      this.handlePop(queued.url, queued.state);
      return;
    }
    this.navigate(queued.target, queued.state, queued.replace);
  }
  handlePop(url, state) {
    if (this.booting) {
      this.bootQueue = { kind: "pop", url, state };
      return;
    }
    const hashOnly = this.isHashOnlyPop(url);
    const regionOnly = !hashOnly && this.isRegionOnlyPop(url);
    const previous = this.currentURL;
    const scroll = this.history.pop(url, state);
    this.pendingNavigation = undefined;
    this.updateURL(url);
    if (hashOnly)
      this.applyHashPop(url);
    else if (regionOnly && previous)
      this.applyRegionPop(previous, url, scroll);
    else
      this.transition(url, true, scroll);
  }
  isHashOnlyPop(url) {
    const current = this.currentURL;
    return Boolean(this.mounted && current && !this.activeLoad && !this.pendingNavigation && url.path === current.path && url.search === current.search && url.hash !== current.hash);
  }
  applyHashPop(url) {
    this.currentURL = url;
    const revision = this.revision;
    this.scroll.scrollToRoute(url, revision).then(() => {
      if (this.mounted && revision === this.revision) {
        this.accessibility.focusFragment(url, () => this.mounted && revision === this.revision);
        this.history.trackDisplayedEntry();
      }
    }).catch((error) => {
      if (this.mounted && revision === this.revision)
        this.options.onError?.(error, url);
    });
  }
  rememberedTarget(target) {
    if (!this.mounted || this.activeLoad || this.pendingNavigation)
      return target;
    if (this.currentURL && target.path === this.currentURL.path)
      return target;
    const memory = recallRegion(target.path);
    if (!memory || target.params.has(memory.regionParam))
      return target;
    const params = new URLSearchParams(target.params);
    params.set(memory.regionParam, memory.id);
    const search = params.toString();
    return { ...target, search: search ? `?${search}` : "", params };
  }
  back() {
    if (typeof history !== "undefined")
      history.back();
  }
  forward() {
    if (typeof history !== "undefined")
      history.forward();
  }
  isHashNavigation(target) {
    const current = this.currentURL;
    return Boolean(current && !this.activeLoad && !this.pendingNavigation && target.path === current.path && target.search === current.search && target.hash !== current.hash);
  }
  navigateHash(target, state, replace = false) {
    const revision = this.revision;
    this.history.saveCurrentScroll();
    this.history.write(target, state, replace);
    this.currentURL = target;
    this.updateURL(target);
    this.scroll.scrollToRoute(target, revision).then(() => {
      if (this.mounted && revision === this.revision) {
        this.accessibility.focusFragment(target, () => this.mounted && revision === this.revision);
        this.history.trackDisplayedEntry();
      }
    }).catch((error) => {
      if (this.mounted && revision === this.revision)
        this.options.onError?.(error, target);
    });
  }
  regionNavigation(target) {
    const current = this.currentURL;
    const page = this.activePage;
    if (!this.mounted || !current)
      return;
    if (this.activeLoad || this.pendingNavigation)
      return;
    if (!hasRegions(page))
      return;
    if (!this.isRegionURL(target, page))
      return;
    const next = resolveRegionId(page, target)?.id;
    if (!next)
      return;
    if (canonicalRegionURL(page, target))
      return "apply";
    if (next !== page.region.value)
      return "apply";
    return target.hash === current.hash ? "noop" : "apply";
  }
  isRegionOnlyPop(url) {
    if (!this.mounted || !this.currentURL)
      return false;
    if (this.activeLoad || this.pendingNavigation)
      return false;
    const page = this.activePage;
    return Boolean(page && hasRegions(page) && this.isRegionURL(url, page));
  }
  isRegionURL(url, page) {
    const current = this.currentURL;
    return url.path === current.path && sameRegionSearch(url, current, page.regionParam);
  }
  async navigateRegion(target, state, replace) {
    const page = this.activePage;
    const previous = this.currentURL;
    if (!page || !previous)
      return;
    const resolution = resolveRegionId(page, target);
    const region = resolution?.id;
    if (!resolution || region === undefined)
      return;
    const revision = this.revision;
    if (page.strictRegions && resolution.unknown !== undefined) {
      if (this.mounted && revision === this.revision) {
        this.options.onError?.(new Error(`Unknown Yvee region: ${resolution.unknown}`), target);
      }
      return;
    }
    if (region !== page.region.value) {
      const epoch = this.regionEpoch;
      const decision = await this.regionGuardDecision(page, target, region, page.region.value);
      if (decision === "stale")
        return;
      if (!this.mounted || revision !== this.revision || this.activePage !== page || epoch !== this.regionEpoch)
        return;
      if (decision.kind === "stop")
        return;
      if (decision.kind === "redirect") {
        this.regionGuardRedirect(decision, target);
        return;
      }
      if (page.regionWillLeave) {
        try {
          await page.regionWillLeave({
            from: page.region.value,
            to: region,
            url: target,
            params: page.params,
            data: page.data,
            signal: page.resources.signal
          });
        } catch (error) {
          if (this.mounted && revision === this.revision)
            this.options.onError?.(error, target);
          return;
        }
        if (!this.mounted || revision !== this.revision || this.activePage !== page || epoch !== this.regionEpoch)
          return;
      }
    }
    this.history.saveCurrentScroll();
    this.history.write(target, state, replace);
    this.currentURL = target;
    this.updateURL(target);
    this.history.trackDisplayedEntry();
    const token = { epoch: ++this.regionEpoch, revision };
    this.swapRegion(page, target, region, token).then((result) => {
      if (result === "failed") {
        if (this.isRegionCurrent(page, token))
          this.rollbackRegion(previous, replace);
        return;
      }
      if (result !== "applied" || !this.isRegionCurrent(page, token))
        return;
      this.redirects = 0;
      const address = this.canonicalizeRegion(page, target);
      if (!address.hash)
        return;
      this.scroll.scrollToRoute(address, revision).catch((error) => {
        if (this.mounted && revision === this.revision)
          this.options.onError?.(error, address);
      });
    });
  }
  canonicalizeRegion(page, url) {
    const canonical = canonicalRegionURL(page, url);
    if (!canonical)
      return url;
    this.history.write(canonical, undefined, true);
    this.currentURL = canonical;
    this.updateURL(canonical);
    this.history.trackDisplayedEntry();
    return canonical;
  }
  async applyRegionPop(previous, url, scroll) {
    const page = this.activePage;
    if (!page)
      return;
    const resolution = resolveRegionId(page, url);
    const region = resolution?.id;
    if (!resolution || region === undefined)
      return;
    this.currentURL = url;
    const revision = this.revision;
    const report = (error) => {
      if (this.mounted && revision === this.revision)
        this.options.onError?.(error, url);
    };
    const settle = () => {
      if (url.hash)
        this.scroll.scrollToRoute(url, revision).catch(report);
      else
        this.scroll.restoreScroll(scroll, revision, url).catch(report);
    };
    const deny = (error) => {
      if (!this.mounted || revision !== this.revision)
        return;
      this.currentURL = previous;
      this.restoreURL(previous);
      if (error !== undefined)
        this.options.onError?.(error, url);
    };
    if (page.strictRegions && resolution.unknown !== undefined) {
      deny(new Error(`Unknown Yvee region: ${resolution.unknown}`));
      return;
    }
    if (region === page.region.value) {
      settle();
      return;
    }
    const epoch = this.regionEpoch;
    const decision = await this.regionGuardDecision(page, url, region, page.region.value);
    if (decision === "stale")
      return;
    if (!this.mounted || revision !== this.revision || this.activePage !== page || this.currentURL !== url || epoch !== this.regionEpoch)
      return;
    if (decision.kind === "stop") {
      deny();
      return;
    }
    if (decision.kind === "redirect") {
      this.regionGuardRedirect(decision, url);
      return;
    }
    if (page.regionWillLeave) {
      try {
        await page.regionWillLeave({
          from: page.region.value,
          to: region,
          url,
          params: page.params,
          data: page.data,
          signal: page.resources.signal
        });
      } catch (error) {
        deny(error);
        return;
      }
      if (!this.mounted || revision !== this.revision || this.activePage !== page || this.currentURL !== url || epoch !== this.regionEpoch)
        return;
    }
    const token = { epoch: ++this.regionEpoch, revision };
    this.swapRegion(page, url, region, token).then((result) => {
      if (!this.mounted || revision !== this.revision)
        return;
      if (result === "applied") {
        this.redirects = 0;
        settle();
      } else if (result === "failed")
        this.restoreURL(previous);
    });
  }
  async regionGuardDecision(page, url, region, from) {
    const guards = page.regionGuards?.[region];
    if (!guards || guards.length === 0)
      return { kind: "allow" };
    this.abortRegionGuards();
    const controller = new AbortController;
    this.regionGuardRun = controller;
    try {
      return await checkRegionGuards(guards, {
        app: this.options.app,
        page,
        url,
        params: page.params,
        data: page.data,
        signal: controller.signal,
        region,
        from
      });
    } catch (error) {
      if (controller.signal.aborted)
        return "stale";
      this.options.onError?.(error, url);
      return { kind: "stop" };
    }
  }
  regionGuardRedirect(redirect, url) {
    if (++this.redirects > 10) {
      this.options.onError?.(new Error("Yvee redirect limit exceeded."), url);
      return;
    }
    this.navigate(redirect.to, undefined, redirect.replace ?? true);
  }
  abortRegionGuards() {
    const run = this.regionGuardRun;
    this.regionGuardRun = undefined;
    try {
      run?.abort();
    } catch {}
  }
  async swapRegion(page, url, region, token) {
    if (region === page.region.value)
      return "applied";
    captureRegionScroll(page, page.region.value, this.scrollRoot());
    let module;
    try {
      module = await regionModule(page, region);
    } catch (error) {
      if (!this.isRegionCurrent(page, token))
        return "stale";
      this.options.onError?.(error, url);
      return "failed";
    }
    if (!this.isRegionCurrent(page, token))
      return "stale";
    let nextScope;
    if (page.refreshOnRegionChange && page.fetch) {
      nextScope = new DisposalScope;
      try {
        const fetched = await page.fetch({
          url,
          params: page.params,
          data: page.data,
          signal: nextScope.signal,
          resources: nextScope
        });
        Object.assign(page.data, fetched);
      } catch (error) {
        this.disposeScope(nextScope, url);
        if (!this.isRegionCurrent(page, token))
          return "stale";
        this.options.onError?.(error, url);
        return "failed";
      }
      if (!this.isRegionCurrent(page, token)) {
        this.disposeScope(nextScope, url);
        return "stale";
      }
    }
    const previousScope = page.regionResources;
    const previousRegion = page.region.value;
    const previousHead = this.view.regionHead;
    try {
      previousScope.dispose();
    } catch (error) {
      this.options.onError?.(error, url);
    }
    const scope = nextScope ?? new DisposalScope;
    page.regionResources = scope;
    page.region.value = region;
    let nextHead;
    try {
      nextHead = await regionHead(page, module);
    } catch (error) {
      this.disposeScope(scope, url);
      if (!this.isRegionCurrent(page, token))
        return "stale";
      page.regionResources = new DisposalScope;
      page.region.value = previousRegion;
      this.options.onError?.(error, url);
      return "failed";
    }
    if (!this.isRegionCurrent(page, token)) {
      this.disposeScope(scope, url);
      return "stale";
    }
    const cache = regionCache(page, region);
    const retained = cache.get();
    let content;
    try {
      content = await module.default({
        page,
        cache: {
          get: () => retained,
          set: (value) => {
            if (this.isRegionCurrent(page, token))
              cache.set(value);
          }
        }
      });
    } catch (error) {
      this.disposeScope(scope, url);
      if (!this.isRegionCurrent(page, token))
        return "stale";
      page.regionResources = new DisposalScope;
      page.region.value = previousRegion;
      this.options.onError?.(error, url);
      return "failed";
    }
    if (!this.isRegionCurrent(page, token)) {
      this.disposeScope(scope, url);
      return "stale";
    }
    if ((nextHead || previousHead) && this.view.base) {
      try {
        const committed = await this.commitRegionHead(page, nextHead, previousHead, url, token);
        if (!committed) {
          this.disposeScope(scope, url);
          return "stale";
        }
      } catch (error) {
        this.disposeScope(scope, url);
        if (!this.isRegionCurrent(page, token))
          return "stale";
        page.regionResources = new DisposalScope;
        page.region.value = previousRegion;
        this.options.onError?.(error, url);
        return "failed";
      }
      if (!this.isRegionCurrent(page, token)) {
        this.disposeScope(scope, url);
        return "stale";
      }
    }
    page.regionContent.value = content;
    try {
      await page.regionContent.flush();
    } catch (error) {
      this.options.onError?.(error, url);
    }
    rememberRegion(page, url, region);
    this.restoreRegionScrollAfterFrame(page, region, token);
    this.fireRegionDidEnter(page, region, url, token);
    return "applied";
  }
  async commitRegionHead(page, next, previous, url, token) {
    const base = this.view.base;
    const head = this.view.stage(combineHead(base, next ?? {}), token.revision);
    const previousActive = this.view.active;
    try {
      await head.ready;
      if (!this.isRegionCurrent(page, token)) {
        try {
          head();
        } catch (cleanup) {
          this.options.onError?.(cleanup, url);
        }
        return false;
      }
      previousActive?.();
      await head.activate();
      if (!this.isRegionCurrent(page, token)) {
        try {
          head();
        } catch (cleanup) {
          this.options.onError?.(cleanup, url);
        }
        return false;
      }
    } catch (error) {
      try {
        head();
      } catch (cleanup) {
        this.options.onError?.(cleanup, url);
      }
      try {
        const fallback = this.view.stage(combineHead(base, previous ?? {}), token.revision);
        await fallback.ready;
        await fallback.activate();
        this.view.active = fallback;
        this.view.regionHead = previous;
        this.view.releasePending(fallback);
      } catch (rollback) {
        throw new AggregateError([error, rollback], "Region head commit and rollback failed.");
      }
      throw error;
    }
    this.view.active = head;
    this.view.regionHead = next;
    this.view.releasePending(head);
    return true;
  }
  disposeScope(scope, url) {
    try {
      scope.dispose();
    } catch (error) {
      this.options.onError?.(error, url);
    }
  }
  restoreRegionScrollAfterFrame(page, region, token) {
    scheduleFrame(() => {
      if (!this.mounted || this.activePage !== page || token.epoch !== this.regionEpoch)
        return;
      restoreRegionScroll(page, region, this.scrollRoot());
    });
  }
  fireRegionDidEnter(page, region, url, token) {
    const hook = page.regionDidEnter;
    if (!hook)
      return;
    Promise.resolve().then(() => page.regionDidEnter({ region })).catch((error) => {
      if (this.isRegionCurrent(page, token))
        this.options.onError?.(error, url);
    });
  }
  scrollRoot() {
    if (this.element)
      return this.element;
    return typeof document === "undefined" ? undefined : document;
  }
  isRegionCurrent(page, token) {
    return this.mounted && this.activePage === page && token.epoch === this.regionEpoch && token.revision === this.revision;
  }
  rollbackRegion(previous, replace) {
    this.currentURL = previous;
    if (!replace && this.options.useHistory && location.protocol !== "file:") {
      this.updateURL(previous);
      history.back();
      return;
    }
    this.restoreURL(previous);
  }
  async resolveInitialPage(url) {
    const originalURL = url;
    const controller = new AbortController;
    this.activeLoad = controller;
    const body = document.body;
    const marker = body.dataset.error;
    delete body.dataset.error;
    try {
      const initialStatus = Number(marker);
      let result = await this.options.load(url, controller.signal, initialStatus >= 400 && initialStatus <= 599 ? initialStatus : undefined);
      let redirectCount = 0;
      while (result.kind === "redirect") {
        if (++redirectCount > 10)
          throw new Error("Yvee redirect limit exceeded.");
        url = toURL(result.to);
        result = await this.options.load(url, controller.signal);
      }
      if (urlKey(url) !== urlKey(originalURL))
        this.history.write(url, undefined, true);
      if (result.kind === "ready")
        reconcileBodyError(result.status, body);
      else if (marker !== undefined)
        body.dataset.error = marker;
      return result;
    } catch (error) {
      if (marker !== undefined)
        body.dataset.error = marker;
      throw error;
    } finally {
      if (this.activeLoad === controller)
        this.activeLoad = undefined;
    }
  }
  async transition(url, fromHistory = false, restoredScroll) {
    const revision = this.revision + 1;
    try {
      await this.runTransition(url, fromHistory, restoredScroll);
    } catch (error) {
      if (!this.mounted || revision !== this.revision)
        return;
      const errors = [error];
      try {
        this.view.discardPending();
      } catch (cleanup) {
        errors.push(cleanup);
      }
      try {
        this.discardPendingPages();
      } catch (cleanup) {
        errors.push(cleanup);
      }
      this.options.onLoading(false);
      this.options.onError?.(errors.length === 1 ? error : new AggregateError(errors, "Transition cleanup failed."), url);
      if (this.currentURL)
        this.cancelNavigation(url, fromHistory);
    }
  }
  async runTransition(url, fromHistory = false, restoredScroll) {
    const revision = ++this.revision;
    this.regionEpoch++;
    this.abortRegionGuards();
    this.history.beginTransition();
    this.view.discardPending();
    this.discardPendingPages();
    this.activeLoad?.abort();
    const controller = new AbortController;
    this.activeLoad = controller;
    this.options.onLoading(true);
    let result;
    try {
      result = await this.options.load(url, controller.signal);
    } catch (error) {
      if (this.activeLoad !== controller || !this.mounted)
        return;
      this.activeLoad = undefined;
      this.options.onLoading(false);
      this.options.onError?.(error, url);
      if (this.currentURL)
        this.cancelNavigation(url, fromHistory);
      return;
    }
    if (!this.mounted || revision !== this.revision || controller.signal.aborted) {
      if (result.kind === "ready")
        result.dispose?.();
      return;
    }
    this.activeLoad = undefined;
    if (result.kind === "stop") {
      this.options.onLoading(false);
      if (this.currentURL)
        this.cancelNavigation(url, fromHistory);
      return;
    }
    if (result.kind === "redirect") {
      this.options.onLoading(false);
      this.followRedirect(result);
      return;
    }
    if (result.dispose)
      this.pendingPages.add(result.dispose);
    this.redirects = 0;
    if (result.failure !== undefined)
      this.options.onError?.(result.failure, result.url);
    const nextHead = this.view.stage(combineHead(this.options.getHead(), result.head), revision);
    await nextHead.ready;
    if (!this.mounted || revision !== this.revision || controller.signal.aborted) {
      nextHead();
      return;
    }
    await this.view.setBody(result.body, revision);
    if (!this.mounted || revision !== this.revision || controller.signal.aborted) {
      nextHead();
      return;
    }
    const navigationScroll = this.pendingNavigation?.key === urlKey(url) ? this.pendingNavigation.scroll : undefined;
    await this.view.activate(nextHead, revision);
    if (!this.mounted || revision !== this.revision) {
      nextHead();
      return;
    }
    this.view.active = nextHead;
    this.view.releasePending(nextHead);
    this.clearPendingNavigation(url);
    const previousPage = this.stopPage;
    this.stopPage = result.dispose;
    this.activePage = result.page;
    if (result.page) {
      rememberRegion(result.page, result.url, result.page.region.value);
    }
    if (result.dispose)
      this.pendingPages.delete(result.dispose);
    try {
      previousPage?.();
    } catch (error) {
      this.options.onError?.(error, result.url);
    }
    this.view.base = combineHead(this.options.getHead(), result.baseHead ?? result.head);
    this.view.regionHead = result.regionHead;
    this.view.remember(result.body, combineHead(this.options.getHead(), result.head));
    this.currentURL = result.url;
    reconcileBodyError(result.status);
    if (!this.options.useHistory) {
      this.accessibility.commit(result.url, () => this.mounted && revision === this.revision);
      this.options.onLoading(false);
      return;
    }
    if (fromHistory)
      await this.scroll.restoreScroll(restoredScroll, revision, result.url);
    else {
      this.history.replaceAddressIfNeeded(result.url);
      if (navigationScroll && !result.url.hash) {
        await this.scroll.restoreScroll(navigationScroll, revision, result.url);
      } else {
        await this.scroll.scrollToRoute(result.url, revision);
      }
    }
    if (this.mounted && revision === this.revision) {
      this.accessibility.commit(result.url, () => this.mounted && revision === this.revision);
      this.options.onLoading(false);
    }
  }
  async watchURL() {
    this.stopURL = await StateHook(async (url) => {
      if (!this.mounted || this.ignoreURLHook)
        return;
      await this.transition(url);
    }, [this.options.url], { id: `${this.options.id}_url` });
  }
  followRedirect(result) {
    if (++this.redirects > 10)
      throw new Error("Yvee redirect limit exceeded.");
    this.navigate(result.to, undefined, result.replace ?? true);
  }
  cancelNavigation(url, fromHistory) {
    const pending = this.pendingNavigation;
    this.pendingNavigation = undefined;
    if (!fromHistory && pending?.key === urlKey(url) && !pending.replace && this.options.useHistory && location.protocol !== "file:") {
      this.updateURL(this.currentURL);
      history.back();
      return;
    }
    this.restoreURL(this.currentURL);
  }
  clearPendingNavigation(url) {
    if (this.pendingNavigation?.key === urlKey(url)) {
      this.pendingNavigation = undefined;
    }
  }
  restoreURL(url) {
    this.history.restoreAddress(url);
    this.updateURL(url);
    this.history.trackDisplayedEntry();
  }
  updateURL(url) {
    this.ignoreURLHook = true;
    try {
      this.options.url.value = url;
    } finally {
      this.ignoreURLHook = false;
    }
  }
  initialURL() {
    return toURL(location.protocol === "file:" ? "/" : location.href);
  }
  dispose() {
    this.unmount();
  }
  discardPendingPages() {
    const cleanups = [...this.pendingPages];
    this.pendingPages.clear();
    const errors = [];
    for (const cleanup of cleanups) {
      try {
        cleanup();
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length)
      throw new AggregateError(errors, "Pending page cleanup failed.");
  }
  unmount() {
    this.mountEpoch++;
    this.mounted = false;
    this.booting = false;
    this.bootQueue = undefined;
    this.revision++;
    const stopURL = this.stopURL;
    this.stopURL = undefined;
    const stopPage = this.stopPage;
    this.stopPage = undefined;
    const activeLoad = this.activeLoad;
    this.activeLoad = undefined;
    this.activePage = undefined;
    this.regionEpoch++;
    const errors = [];
    const cleanup = (fn) => {
      try {
        fn();
      } catch (error) {
        errors.push(error);
      }
    };
    cleanup(() => activeLoad?.abort());
    cleanup(() => this.abortRegionGuards());
    cleanup(() => stopURL?.());
    cleanup(() => this.view.releaseActive());
    cleanup(() => this.view.discardPending());
    cleanup(() => this.discardPendingPages());
    cleanup(() => this.navigation.stop());
    cleanup(() => {
      if (this.element?.id)
        Wizard.resetScope(this.element.id);
    });
    cleanup(() => stopPage?.());
    cleanup(() => this.accessibility.dispose());
    if (this.element?.dataset.app === this.options.id)
      delete this.element.dataset.app;
    cleanup(() => this.options.onUnmount());
    this.options.onLoading(false);
    this.currentURL = undefined;
    this.view.reset();
    this.pendingNavigation = undefined;
    this.history.reset();
    if (errors.length)
      throw new AggregateError(errors, "App disposal failed.");
  }
}
function reconcileBodyError(status, body = document.body) {
  if (status >= 400)
    body.dataset.error = String(status);
  else
    delete body.dataset.error;
}
function scheduleFrame(callback) {
  if (typeof requestAnimationFrame === "function") {
    requestAnimationFrame(callback);
    return;
  }
  setTimeout(() => callback(0), 0);
}
// src/yvee/pages/page.tsx
var activeHydration;
var hydrationByOwner = new WeakMap;
var hydrationOwner = new WeakMap;
var hydrationByPage = new WeakMap;
function startHydrationPass(owner) {
  const pass = { consumed: false, closed: false };
  if (owner) {
    hydrationByOwner.set(owner, pass);
    hydrationOwner.set(pass, owner);
  } else {
    activeHydration = pass;
  }
  return pass;
}
function finishHydrationPass(pass) {
  pass.closed = true;
  if (activeHydration === pass)
    activeHydration = undefined;
  const owner = hydrationOwner.get(pass);
  if (owner && hydrationByOwner.get(owner) === pass)
    hydrationByOwner.delete(owner);
}
function bindHydrationPass(page, owner) {
  if ((typeof owner !== "object" || owner === null) && typeof owner !== "function")
    return;
  const pass = hydrationByOwner.get(owner);
  if (pass && !pass.closed)
    hydrationByPage.set(page, pass);
}
function captureHydrationPass() {
  return activeHydration && !activeHydration.closed ? activeHydration : undefined;
}

class Page {
  resources = new DisposalScope;
  url = { path: "/", search: "", hash: "", params: new URLSearchParams };
  path = "/";
  params = {};
  data = {};
  error;
  status = 200;
  #hydration = typeof document === "undefined" ? undefined : captureHydrationPass();
  regionParam;
  defaultRegion;
  rememberRegion;
  regions;
  keepAlive;
  regionGuards;
  refreshOnRegionChange;
  strictRegions;
  region = State("");
  regionContent = State(undefined);
  regionResources = new DisposalScope;
  ssrData() {
    if (typeof document === "undefined")
      return this.data;
    const pass = hydrationByPage.get(this) ?? this.#hydration;
    if (!pass || pass.closed || pass.consumed)
      return;
    pass.consumed = true;
    return this.data;
  }
}

class MissingPage extends Page {
  body() {
    return /* @__PURE__ */ jsxDEV("main", {
      role: "status",
      children: [
        "Page not found: ",
        this.path
      ]
    }, undefined, true, undefined, this);
  }
}

class FailurePage extends Page {
  status = 500;
  body() {
    return /* @__PURE__ */ jsxDEV("main", {
      role: "alert",
      children: "This page could not be loaded."
    }, undefined, false, undefined, this);
  }
}

// src/yvee/app/browser.ts
class BrowserAppSupport {
  core;
  app;
  options;
  client;
  constructor(core, app, root, load, options, hooks) {
    this.core = core;
    this.app = app;
    this.options = options;
    this.client = new YveeClient({
      id: core.id,
      base: options.base,
      useHistory: options.history,
      url: core.url,
      root,
      app: this.app,
      load,
      getHead: () => core.values,
      getLayout: () => core.layout,
      onLoading: (loading) => hooks.onLoading?.(loading),
      onError: (error, url) => hooks.onError?.(error, url),
      onMount: () => hooks.onMount?.(),
      onUnmount: () => hooks.onUnmount()
    });
  }
  render(options, server) {
    this.prepare(options);
    const renderer = server({
      ...options.id ? { id: options.id } : {},
      ...options.class ? { class: options.class } : {},
      data: this.core.data
    });
    return { renderer, mount: this.startMount(options) };
  }
  mount(options = {}) {
    this.prepare(options);
    return this.startMount(options);
  }
  prepare(options) {
    const inBrowser = typeof document !== "undefined";
    this.core.data = options.data ?? (inBrowser ? readBootstrapData(options.id ?? this.core.id, options.id === undefined && this.options.hasGeneratedId) : undefined) ?? {};
  }
  startMount(options) {
    const inBrowser = typeof document !== "undefined";
    const hydration = inBrowser ? startHydrationPass(this.app) : undefined;
    const mount = inBrowser ? this.client.mount({
      ...options.id ? { id: options.id } : {},
      ...options.class ? { className: options.class } : {},
      ...options.hydrate === undefined ? {} : { hydrate: options.hydrate },
      ...options.nonce === undefined ? {} : { nonce: options.nonce }
    }).then((stop) => {
      document.body.dataset.yveeReady = "true";
      return stop;
    }) : Promise.resolve(() => {});
    if (hydration) {
      mount.then(() => finishHydrationPass(hydration), () => finishHydrationPass(hydration));
    }
    mount.catch(() => {});
    return mount;
  }
  dispose() {
    this.client.dispose();
  }
}
function readBootstrapData(owner, allowDocumentRootAdoption = false) {
  const script = document.getElementById("ssr");
  if (!script?.textContent)
    return;
  const declaredOwner = script.getAttribute?.("data-yvee-owner") ?? null;
  const legacyBodyOwner = document.body?.id;
  const hasDocumentRootOwner = legacyBodyOwner !== undefined && legacyBodyOwner !== "";
  if (declaredOwner !== null ? declaredOwner !== owner && !(allowDocumentRootAdoption && hasDocumentRootOwner && legacyBodyOwner === declaredOwner) : legacyBodyOwner !== owner)
    return;
  try {
    const value = JSON.parse(script.textContent);
    if (typeof value === "object" && value !== null && !Array.isArray(value)) {
      return value;
    }
    throw new TypeError("Yvee SSR payload must be a JSON object.");
  } catch {
    console.error("Could not read Yvee SSR payload.");
    return;
  }
}

// src/yvee/client/load-page.ts
async function loadPage({
  app,
  routes,
  globalGuards,
  errors,
  error,
  url,
  data,
  signal
}) {
  const match = routes.find(url.path);
  const Controller = match?.entry.controller;
  const status = error ?? (Controller ? undefined : 404);
  const ErrorPage = errors.get(status ?? 404) ?? (status === 404 ? MissingPage : FailurePage);
  const page = status === undefined && Controller ? new Controller : new ErrorPage;
  bindHydrationPass(page, app);
  if (status !== undefined)
    page.status = status;
  assignRoute(page, url, match?.params, data);
  ownPageSignal(page, signal);
  try {
    const decision = await checkGuards([...globalGuards, ...guardsFor(page.constructor)], { app, page, url, params: page.params, data: page.data, signal });
    if (decision.kind !== "allow") {
      disposePage(page);
      return decision;
    }
    const loaded = await renderPage(page, url, app, signal);
    if ("decision" in loaded) {
      disposePage(page);
      return loaded.decision;
    }
    return { ...loaded, url, dispose: pageDispose(page) };
  } catch (failure) {
    disposePage(page);
    if (signal.aborted)
      throw signal.reason ?? failure;
    return renderFailure({
      app,
      errors,
      globalGuards,
      url,
      data,
      failure,
      signal,
      original: page
    });
  }
}
function assignRoute(page, url, params, data) {
  page.url = url;
  page.path = url.path;
  page.params = params ?? {};
  page.data = Object.assign(Object.create(null), page.data, data);
}
async function renderPage(page, url, app, signal) {
  if (signal.aborted)
    throw signal.reason ?? new Error("Page load aborted.");
  assertStrictRegion(page);
  if (page.fetch) {
    const fetched = await page.fetch({
      url,
      params: page.params,
      data: page.data,
      signal: page.resources.signal,
      resources: page.resources
    });
    page.resources.signal.throwIfAborted();
    Object.assign(page.data, fetched);
  }
  if (signal.aborted)
    throw signal.reason ?? new Error("Page load aborted.");
  const region = await initializeRegion(page, app, signal);
  if (region.decision)
    return { decision: region.decision };
  if (signal.aborted)
    throw signal.reason ?? new Error("Page load aborted.");
  const bodyModule = await page.body?.();
  if (signal.aborted)
    throw signal.reason ?? new Error("Page load aborted.");
  const { bodyValue, moduleHead } = await resolveBodyModule(bodyModule, page);
  signal.throwIfAborted();
  const routeHead = await page.head?.();
  signal.throwIfAborted();
  const baseHead = combineHead(normalizeHeadValue(moduleHead), normalizeHeadValue(routeHead));
  const head = region.head ? combineHead(baseHead, region.head) : baseHead;
  return {
    kind: "ready",
    status: page.status,
    head,
    ...region.head ? { regionHead: region.head } : {},
    baseHead,
    body: Array.isArray(bodyValue) ? bodyValue : [bodyValue ?? ""],
    page
  };
}
function assertStrictRegion(page) {
  if (!page.strictRegions)
    return;
  if (resolveRegionId(page, page.url)?.unknown !== undefined) {
    throw new Response(null, { status: 404 });
  }
}
async function initializeRegion(page, app, signal) {
  if (!page.regions || !page.regionParam)
    return {};
  const resolution = resolveRegionId(page, page.url);
  if (!resolution?.id)
    return {};
  const id = resolution.id;
  const decision = await entryRegionDecision(page, app, id, signal);
  if (decision)
    return { decision };
  page.region.value = id;
  const module = await regionModule(page, id);
  signal.throwIfAborted();
  const content = await module.default({ page, cache: regionCache(page, id) });
  signal.throwIfAborted();
  page.regionContent.value = content;
  const head = await regionHead(page, module);
  signal.throwIfAborted();
  return head === undefined ? {} : { head };
}
async function entryRegionDecision(page, app, region, signal) {
  const guards = page.regionGuards?.[region];
  if (!guards || guards.length === 0)
    return;
  const decision = await checkRegionGuards(guards, {
    app,
    page,
    url: page.url,
    params: page.params,
    data: page.data,
    signal,
    region,
    from: undefined
  });
  return decision.kind === "allow" ? undefined : decision;
}
async function resolveBodyModule(value, page) {
  if (!isLazyPageModule(value)) {
    return { bodyValue: value, moduleHead: undefined };
  }
  const moduleHead = typeof value.head === "function" ? await value.head({ page }) : await value.head;
  const bodyValue = typeof value.default === "function" ? await value.default({ page }) : await value.default;
  return { bodyValue, moduleHead };
}
function isLazyPageModule(value) {
  return typeof value === "object" && value !== null && "default" in value;
}
async function renderFailure({
  app,
  errors,
  globalGuards,
  url,
  data,
  failure,
  signal,
  original
}) {
  const status = failure instanceof Response && failure.status >= 400 ? failure.status : 500;
  const ErrorPage = errors.get(status) ?? (status === 404 ? MissingPage : FailurePage);
  if (original.constructor === ErrorPage)
    throw failure;
  const page = new ErrorPage;
  bindHydrationPass(page, app);
  assignRoute(page, url, original.params, data);
  page.error = failure;
  page.status = status;
  ownPageSignal(page, signal);
  try {
    const decision = await checkGuards([...globalGuards, ...guardsFor(page.constructor)], { app, page, url, params: page.params, data: page.data, signal });
    if (decision.kind !== "allow") {
      disposePage(page);
      return decision;
    }
    const rendered = await renderPage(page, url, app, signal);
    if ("decision" in rendered) {
      disposePage(page);
      return rendered.decision;
    }
    return { ...rendered, url, failure, dispose: pageDispose(page) };
  } catch (error) {
    disposePage(page);
    if (signal.aborted)
      throw signal.reason ?? error;
    throw new AggregateError([failure, error], "Yvee error page failed to render.");
  }
}
function ownPageSignal(page, signal) {
  const abort = () => {
    try {
      disposePage(page);
    } catch {
      console.error("Yvee aborted page cleanup failed");
    }
  };
  if (signal.aborted)
    abort();
  else {
    signal.addEventListener("abort", abort, { once: true });
    page.resources.defer(() => signal.removeEventListener("abort", abort));
  }
}
function disposePage(page) {
  const errors = [];
  try {
    page.regionResources.dispose();
  } catch (error) {
    errors.push(error);
  }
  try {
    page.resources.dispose();
  } catch (error) {
    errors.push(error);
  }
  clearRegionCache(page);
  if (errors.length === 1)
    throw errors[0];
  if (errors.length)
    throw new AggregateError(errors, "Yvee page cleanup failed.");
}
function pageDispose(page) {
  return () => disposePage(page);
}

// src/yvee/routing/routes.ts
var errorCodes = new WeakMap;
function error(status) {
  if (!Number.isInteger(status) || status < 400 || status > 599) {
    throw new RangeError("Expected an HTTP error status between 400 and 599.");
  }
  return (controller) => {
    errorCodes.set(controller, status);
    return controller;
  };
}
var errorStatus = (controller) => errorCodes.get(controller);
var metadataByController = new WeakMap;
var annotate = (path, transport) => (controller) => {
  const metadata = metadataByController.get(controller) ?? [];
  metadataByController.set(controller, [...metadata, { path, transport }]);
  return controller;
};
var page = (path = "/") => annotate(path, "page");
var route = page;
var socketRoute = (path = "/") => annotate(path, "socket");
var routeMetadata = (controller) => metadataByController.get(controller) ?? [];
function compilePath(path, base) {
  const normalizedBase = normalizePath(base);
  const normalizedRoute = normalizePath(path);
  const prefix = normalizedBase === "/" ? "" : normalizedBase;
  const suffix = normalizedRoute === "/" ? "" : normalizedRoute;
  const normalized = normalizePath(`${prefix}/${suffix}`);
  const names = [];
  if (normalized === "/") {
    return { path: normalized, expression: /^\/?$/, names };
  }
  const segments = normalized.slice(1).split("/");
  const pattern = segments.map((segment) => {
    if (!segment.startsWith(":")) {
      const escaped = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const encoded = encodeURIComponent(segment);
      return encoded === segment ? escaped(segment) : `(?:${escaped(segment)}|${escaped(encoded)})`;
    }
    const name = segment.slice(1);
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name) || names.includes(name)) {
      throw new TypeError(`Invalid route parameter: ${segment}`);
    }
    names.push(name);
    return "([^/]+)";
  }).join("/");
  return {
    path: normalized,
    expression: new RegExp(`^/${pattern}/?$`),
    names
  };
}

class RouteBook {
  base;
  entries = [];
  constructor(base = "/") {
    this.base = base;
  }
  add(path, controller, transport = "page") {
    const compiled = compilePath(path, this.base);
    const duplicate = this.entries.some((entry) => entry.path === compiled.path && entry.transport === transport);
    if (duplicate)
      throw new Error(`Route already registered: ${compiled.path}`);
    const entry = { ...compiled, controller, transport };
    this.entries.push(entry);
    return entry;
  }
  find(path, transport = "page") {
    const candidate = normalizePath(path);
    for (const entry of this.entries) {
      if (entry.transport !== transport)
        continue;
      const match = entry.expression.exec(candidate);
      if (!match)
        continue;
      const params = {};
      entry.names.forEach((name, index) => {
        Object.defineProperty(params, name, {
          configurable: true,
          enumerable: true,
          value: decodeURIComponent(match[index + 1] ?? ""),
          writable: true
        });
      });
      return { entry, params };
    }
    return;
  }
  all(transport) {
    return this.entries.filter((entry) => !transport || entry.transport === transport);
  }
}

// src/yvee/app/core.ts
var appByCore = new WeakMap;

class YveeAppCore extends HeadDefaults {
  id;
  routes;
  data = {};
  pageErrors = new Map;
  globalGuards = [];
  layout;
  constructor(id, base = "/") {
    super();
    this.id = id;
    this.routes = new RouteBook(normalizePath(base));
  }
  bindApp(app) {
    appByCore.set(this, app);
  }
  Main(layout) {
    this.layout = layout;
    return this;
  }
  use(...guards) {
    this.globalGuards.push(...guards);
    return this;
  }
  head(value) {
    super.head(value);
    return this;
  }
  route(path) {
    return (controller) => {
      this.routes.add(path, controller);
      return controller;
    };
  }
  error(code, controller) {
    this.pageErrors.set(code, controller);
    return this;
  }
  register(...controllers) {
    for (const controller of controllers) {
      const status = errorStatus(controller);
      if (status !== undefined)
        this.error(status, controller);
      for (const metadata of routeMetadata(controller)) {
        this.routes.add(metadata.path, controller, metadata.transport);
      }
    }
    return this;
  }
  listRoutes(transport) {
    return this.routes.all(transport);
  }
  listPaths() {
    return [...new Set(this.routes.all("page").map(({ path }) => path.split("/").map((segment) => segment.startsWith(":") ? segment.slice(1) : segment).join("/")))];
  }
  load(url, signal, error) {
    return loadPage({
      app: appByCore.get(this),
      routes: this.routes,
      globalGuards: this.globalGuards,
      errors: this.pageErrors,
      url,
      data: this.data,
      ...error === undefined ? {} : { error },
      signal
    });
  }
}

// src/yvee/rendering/request.ts
function snapshotData(value, seen = new WeakMap) {
  if (value === null || typeof value !== "object") {
    if (typeof value === "function" || typeof value === "symbol")
      throw new TypeError("SSR data must be plain data; use dataFactory for request-owned services.");
    return value;
  }
  const previous = seen.get(value);
  if (previous)
    return previous;
  const proto = Object.getPrototypeOf(value);
  if (!Array.isArray(value) && proto !== Object.prototype && proto !== null) {
    throw new TypeError("SSR data must be plain data; use dataFactory for request-owned services.");
  }
  const copy = Array.isArray(value) ? [] : Object.create(proto);
  seen.set(value, copy);
  for (const key of Reflect.ownKeys(value)) {
    if (Array.isArray(value) && key === "length")
      continue;
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!("value" in descriptor))
      throw new TypeError("SSR data must not contain accessors.");
    Object.defineProperty(copy, key, { value: snapshotData(descriptor.value, seen), enumerable: descriptor.enumerable ?? false, configurable: true, writable: true });
  }
  if (Array.isArray(value))
    copy.length = value.length;
  return Object.freeze(copy);
}

// src/dom/render/output-budget.dom.ts
class ServerOutputLimitError extends Error {
  maxOutputBytes;
  constructor(maxOutputBytes) {
    super(`Server output exceeded the ${maxOutputBytes} byte limit`);
    this.name = "ServerOutputLimitError";
    Object.defineProperty(this, "maxOutputBytes", {
      configurable: false,
      enumerable: true,
      value: maxOutputBytes,
      writable: false
    });
  }
}

class OutputBudget {
  maxOutputBytes;
  reserved = 0;
  pendingHighSurrogate = false;
  constructor(maxOutputBytes) {
    this.maxOutputBytes = maxOutputBytes;
    if (!Number.isSafeInteger(maxOutputBytes) || maxOutputBytes <= 0) {
      throw new RangeError("maxOutputBytes must be a positive safe integer");
    }
  }
  reserveBytes(bytes) {
    if (this.pendingHighSurrogate) {
      throw new RangeError("use reserveSpan to resolve the pending surrogate in document order");
    }
    if (!Number.isSafeInteger(bytes) || bytes < 0) {
      throw new RangeError("reserved bytes must be a non-negative safe integer");
    }
    this.ensureFits(bytes);
    this.reserved += bytes;
  }
  reserveSpan(span) {
    let added = 0;
    let pending = this.pendingHighSurrogate;
    let index = 0;
    if (pending) {
      if (span.length === 0)
        return 0;
      if (span.length > 0 && isLowSurrogate(span.charCodeAt(0))) {
        added += 4;
        index = 1;
      } else {
        added += 3;
      }
      pending = false;
    }
    for (;index < span.length; index++) {
      const unit = span.charCodeAt(index);
      if (isHighSurrogate(unit)) {
        if (index + 1 < span.length) {
          if (isLowSurrogate(span.charCodeAt(index + 1))) {
            added += 4;
            index++;
          } else {
            added += 3;
          }
        } else {
          pending = true;
        }
      } else if (isLowSurrogate(unit)) {
        added += 3;
      } else if (unit <= 127) {
        added += 1;
      } else if (unit <= 2047) {
        added += 2;
      } else {
        added += 3;
      }
    }
    this.ensureFits(added);
    this.reserved += added;
    this.pendingHighSurrogate = pending;
    return added;
  }
  finish() {
    if (!this.pendingHighSurrogate)
      return 0;
    this.ensureFits(3);
    this.reserved += 3;
    this.pendingHighSurrogate = false;
    return 3;
  }
  separate() {
    return this.finish();
  }
  checkpoint() {
    return { reservedBytes: this.reserved, pendingHighSurrogate: this.pendingHighSurrogate };
  }
  rollback(checkpoint) {
    if (!Number.isSafeInteger(checkpoint.reservedBytes) || checkpoint.reservedBytes < 0 || checkpoint.reservedBytes > this.reserved) {
      throw new RangeError("checkpoint is not an earlier output budget state");
    }
    this.reserved = checkpoint.reservedBytes;
    this.pendingHighSurrogate = checkpoint.pendingHighSurrogate;
  }
  ensureFits(bytes) {
    if (bytes > this.maxOutputBytes - this.reserved) {
      throw new ServerOutputLimitError(this.maxOutputBytes);
    }
  }
}
var isHighSurrogate = (unit) => unit >= 55296 && unit <= 56319;
var isLowSurrogate = (unit) => unit >= 56320 && unit <= 57343;

// src/yvee/rendering/server.tsx
function createServerRenderer(context, options = {}) {
  if (options.maxOutputBytes !== undefined && (!Number.isSafeInteger(options.maxOutputBytes) || options.maxOutputBytes <= 0)) {
    throw new RangeError("maxOutputBytes must be a positive safe integer");
  }
  const id = options.id ?? context.id;
  const withStatus = async (request) => {
    const { url: input, data, error, nonce } = request;
    const url = toYveeURL(input);
    const signal = request.signal ?? new AbortController().signal;
    const cleanups = [];
    const budget = options.maxOutputBytes === undefined ? undefined : new OutputBudget(options.maxOutputBytes);
    let failure;
    let failed = false;
    let reason;
    try {
      signal.throwIfAborted();
      const input = data ?? options.data ?? context.data;
      const payload = options.dataFactory ? await options.dataFactory({ ...request, signal, onDispose: (cleanup) => {
        cleanups.push(cleanup);
      } }) : snapshotData(input);
      signal.throwIfAborted();
      let loaded = await resolvePage(context, url, payload, error, signal);
      if (loaded.kind === "stop") {
        reason = "guard-stop";
        loaded = await resolvePage({ ...context, guards: [] }, url, payload, 403, signal);
        if (loaded.kind === "stop") {
          const page = new FailurePage;
          page.status = 403;
          loaded = { kind: "ready", status: 403, body: [page.body()], head: {}, url };
        }
      }
      if (loaded.dispose)
        cleanups.push(loaded.dispose);
      const head = combineHead(context.defaults, loaded.head);
      const body = await renderBody(loaded.body, context.layout, options.class, id, nonce, budget, signal);
      const status = loaded.status;
      const html = await renderDocument(body, head, id, status, nonce, payload, options.dataFactory ? input : undefined, budget, signal);
      signal.throwIfAborted();
      return { html, status, ...reason === undefined ? {} : { reason } };
    } catch (error) {
      failure = signal.aborted ? signal.reason : error;
      failed = true;
      throw failure;
    } finally {
      const errors = [];
      for (const cleanup of cleanups.reverse()) {
        try {
          await cleanup();
        } catch (error) {
          errors.push(error);
        }
      }
      if (errors.length)
        throw new AggregateError(failed ? [failure, ...errors] : errors, "SSR request cleanup failed.");
    }
  };
  return Object.assign(async (request) => (await withStatus(request)).html, { withStatus });
}
async function resolvePage(context, initialURL, data, error, signal) {
  let url = initialURL;
  for (let redirects = 0;redirects <= 10; redirects++) {
    const result = await loadPage({
      app: context.app,
      routes: context.routes,
      globalGuards: context.guards,
      errors: context.errors,
      ...error === undefined ? {} : { error },
      url,
      data,
      signal
    });
    if (result.kind !== "redirect")
      return result;
    if (redirects === 10)
      throw new Error("Yvee redirect limit exceeded during server rendering.");
    error = undefined;
    url = toURL(result.to);
  }
  throw new Error("Yvee redirect limit exceeded during server rendering.");
}
async function renderBody(body, layout, className, id, nonce, budget, signal) {
  const root = State(body);
  const content = layout ? await layout(root) : root;
  const tree = content instanceof DOM ? content : /* @__PURE__ */ jsxDEV("main", {
    class: className,
    children: content
  }, undefined, false, undefined, this);
  return (await renderDomWithBudget(tree, new Idm(id, 0, nonce), budget, signal)).ctx;
}
async function renderDocument(body, head, id, status, nonce, data, fallback, budget, signal) {
  const headParts = await renderHead(head, "root", nonce, budget, signal);
  const bootstrap = renderBootstrap(data, nonce, fallback, id, budget);
  const chunks = [
    "<!doctype html>",
    '<html lang="en">',
    "<head>",
    ...headParts,
    bootstrap,
    "</head>",
    `<body id="${escapeAttribute(id)}"${status >= 400 ? ` data-error="${Number(status)}"` : ""}>${body}</body>`,
    "</html>"
  ];
  for (const chunk of [
    chunks[0],
    '<html lang="en">',
    "<head>",
    "</head>",
    `<body id="${escapeAttribute(id)}"${status >= 400 ? ` data-error="${Number(status)}"` : ""}>`,
    "</body>",
    "</html>"
  ])
    budget?.reserveSpan(chunk);
  const html = chunks.join("");
  budget?.finish();
  return html;
}
function renderBootstrap(data, nonce, fallback, owner, budget) {
  const options = { id: "ssr", owner, ...nonce === undefined ? {} : { nonce } };
  try {
    return budget ? renderJSONScriptBounded(data, options, budget) : renderJSONScript(data, options);
  } catch (error) {
    if (fallback === undefined || !(error instanceof TypeError))
      throw error;
    try {
      return budget ? renderJSONScriptBounded(fallback, options, budget) : renderJSONScript(fallback, options);
    } catch (fallbackError) {
      if (!(fallbackError instanceof TypeError))
        throw fallbackError;
      return "";
    }
  }
}
async function renderHead(head, owner, nonce, budget, signal) {
  head = await resolveHeadSeo(head);
  head = resolveHeadAssets(head);
  const parts = [];
  const base = head.base?.at(-1);
  if (base)
    parts.push(renderHeadElement("base", base, owner, budget, undefined, false));
  if (head.description) {
    parts.push(renderHeadElement("meta", {
      name: "description",
      content: head.description
    }, owner, budget, undefined, false));
  }
  for (const meta of head.meta ?? []) {
    parts.push(renderHeadElement("meta", meta, owner, budget, undefined, false));
  }
  for (const script of head.script ?? []) {
    const { body, ...attrs } = script;
    parts.push(renderHeadElement("script", { ...attrs, ...nonce === undefined ? {} : { nonce } }, owner, budget, inlineContent("script", body)));
  }
  for (const src of asArray3(head.js)) {
    parts.push(renderHeadElement("script", { src, ...nonce === undefined ? {} : { nonce } }, owner, budget));
  }
  if (head.title)
    parts.push(renderHeadElement("title", {}, owner, budget, head.title, true));
  if (head.style) {
    parts.push(renderHeadElement("style", { ...nonce === undefined ? {} : { nonce } }, owner, budget, inlineContent("style", head.style)));
  }
  for (const link of head.link ?? []) {
    parts.push(renderHeadElement("link", link, owner, budget, undefined, false));
  }
  for (const href of asArray3(head.css)) {
    parts.push(renderHeadElement("link", { rel: "stylesheet", href }, owner, budget, undefined, false));
  }
  if (head.elements?.length) {
    parts.push((await renderHeadElements(head.elements, owner, `${owner}:h`, nonce, budget, signal)).ctx);
  }
  return parts;
}
function renderHeadElement(tag, attributes, owner, budget, content, escapedContent = false) {
  const marked = {
    ...attributes,
    "data-yv": owner
  };
  const output = [];
  const append = (span) => {
    budget?.reserveSpan(span);
    output.push(span);
  };
  append(`<${tag}`);
  for (const [name, value] of Object.entries(marked)) {
    validateAttribute(name, value);
    if (value === false)
      continue;
    append(` ${name}`);
    if (value === true)
      continue;
    append('="');
    writeEscapedHTML(value, append);
    append('"');
  }
  append(">");
  if (content !== undefined) {
    if (escapedContent)
      writeEscapedHTML(content, append);
    else
      append(content);
  }
  if (!new Set(["base", "meta", "link"]).has(tag))
    append(`</${tag}>`);
  return output.join("");
}
var escapeAttribute = escapeHTML;
function asArray3(value) {
  if (value === undefined)
    return [];
  return Array.isArray(value) ? value : [value];
}
function toYveeURL(value) {
  if (typeof value === "string" || value instanceof URL)
    return toURL(value);
  return toURL(`${value.path}${value.search}${value.hash}`);
}

// src/yvee/app/server.ts
function createAppServer(core, app) {
  return (options = {}) => createServerRenderer({
    id: core.id,
    defaults: core.values,
    routes: core.routes,
    errors: core.pageErrors,
    guards: core.globalGuards,
    data: core.data,
    ...core.layout ? { layout: core.layout } : {},
    app
  }, options);
}

// src/yvee/platform/websocket.ts
class SocketController {
  connection;
  path = "/";
  params = {};
  state = State("connecting");
  queue = [];
  disposed = false;
  open(_event) {}
  message(_event) {}
  close(_event) {}
  error(_event) {}
  messageError(error, phase, _event) {
    console.error("Yvee socket message failed");
  }
  send(value) {
    const socket = this.connection;
    if (socket && socket.readyState === WebSocket.OPEN) {
      this.transmit(socket, value);
      return;
    }
    if (!this.disposed)
      this.queue.push(value);
  }
  sendJson(value) {
    if (this.connection?.readyState === WebSocket.OPEN)
      this.connection.send(JSON.stringify(value));
  }
  attach(socket) {
    this.connection = socket;
    this.state.value = "connecting";
  }
  opened() {
    this.state.value = "open";
  }
  flush() {
    const socket = this.connection;
    if (!socket || socket.readyState !== WebSocket.OPEN)
      return;
    while (this.queue.length)
      this.transmit(socket, this.queue.shift());
  }
  closed() {
    this.state.value = "closed";
  }
  dispose() {
    this.disposed = true;
    this.queue.length = 0;
    this.state.value = "closed";
  }
  transmit(socket, value) {
    try {
      socket.send(JSON.stringify(value));
    } catch (error) {
      console.error("Yvee socket send failed");
    }
  }
  onMessage(handler, options = {}) {
    const previous = this.message.bind(this);
    this.message = async (event) => {
      const report = (error, phase) => {
        if (options.onError)
          options.onError(error, phase, event);
        else
          this.messageError(error, phase, event);
      };
      try {
        await previous(event);
      } catch (error) {
        report(error, "handler");
      }
      let value;
      try {
        if (typeof event.data !== "string")
          throw new TypeError("Expected a JSON text frame.");
        value = JSON.parse(event.data);
      } catch (error) {
        report(error, "parse");
        return;
      }
      try {
        if (options.validate && !options.validate(value))
          throw new TypeError("Socket payload validation failed.");
      } catch (error) {
        report(error, "validation");
        return;
      }
      try {
        await handler(value, event);
      } catch (error) {
        report(error, "handler");
      }
    };
    return this;
  }
}

class SocketHub {
  app;
  connections = new Map;
  constructor(app) {
    this.app = app;
  }
  load(path, options = {}) {
    options.signal?.throwIfAborted();
    if (typeof WebSocket === "undefined")
      throw new Error("WebSocket is not available in this environment.");
    const base = typeof location === "undefined" ? "http://localhost" : location.href;
    const address = new URL(path, base);
    if (address.protocol === "https:")
      address.protocol = "wss:";
    else if (address.protocol === "http:")
      address.protocol = "ws:";
    else if (!["ws:", "wss:"].includes(address.protocol))
      throw new TypeError("Unsupported WebSocket protocol.");
    const match = this.app.routes.find(address.pathname, "socket");
    if (!match)
      throw new Error(`No WebSocket route matches ${path}`);
    const existing = this.connections.get(path);
    if (existing)
      return existing.controller;
    const attempts = options.retry?.attempts ?? 0;
    const delay = options.retry?.delay ?? 250;
    const maxDelay = options.retry?.maxDelay ?? 30000;
    if (!Number.isSafeInteger(attempts) || attempts < 0 || !Number.isFinite(delay) || delay < 0 || !Number.isFinite(maxDelay) || maxDelay < delay) {
      throw new RangeError("Invalid WebSocket retry policy.");
    }
    const Controller = match.entry.controller;
    const controller = new Controller;
    controller.path = path;
    controller.params = match.params;
    const scope = new DisposalScope;
    this.connections.set(path, { controller, scope });
    scope.defer(() => {
      if (this.connections.get(path)?.controller === controller)
        this.connections.delete(path);
    });
    scope.defer(() => controller.dispose());
    if (options.signal)
      scope.listen(options.signal, "abort", () => this.unload(path), { once: true });
    let retries = 0;
    const report = (_error) => console.error("Yvee socket callback failed");
    const connect = () => {
      if (scope.disposed)
        return;
      const socket = new WebSocket(address);
      controller.attach(socket);
      const connection = new DisposalScope;
      const release = scope.defer(() => connection.dispose());
      connection.defer(() => {
        if (socket.readyState < WebSocket.CLOSING)
          socket.close();
      });
      connection.listen(socket, "open", (event) => {
        controller.opened();
        try {
          Promise.resolve(controller.open(event)).catch(report);
        } catch (error) {
          report(error);
        }
        controller.flush();
      });
      connection.listen(socket, "message", (event) => {
        try {
          Promise.resolve(controller.message(event)).catch(report);
        } catch (error) {
          report(error);
        }
      });
      connection.listen(socket, "error", (event) => {
        try {
          Promise.resolve(controller.error(event)).catch(report);
        } catch (error) {
          report(error);
        }
      });
      connection.listen(socket, "close", (event) => {
        release();
        controller.closed();
        try {
          Promise.resolve(controller.close(event)).catch(report);
        } catch (error) {
          report(error);
        }
        if (scope.disposed)
          return;
        if (retries < attempts)
          scope.timeout(() => {
            try {
              connect();
            } catch (error) {
              report(error);
              scope.dispose();
            }
          }, Math.min(maxDelay, delay * 2 ** retries++));
        else
          scope.dispose();
      });
    };
    try {
      connect();
    } catch (error) {
      scope.dispose();
      throw error;
    }
    return controller;
  }
  unload(path) {
    this.connections.get(path)?.scope.dispose();
  }
  closeAll() {
    const errors = [];
    for (const { scope } of [...this.connections.values()]) {
      try {
        scope.dispose();
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length)
      throw new AggregateError(errors, "Socket cleanup failed.");
  }
}

// src/yvee/app.ts
class Yvee extends YveeAppCore {
  url;
  loading;
  socket;
  hasGeneratedId;
  history;
  resources = new DisposalScope;
  root;
  browser;
  makeServer;
  onError;
  constructor(options = {}) {
    const hasGeneratedId = options.id === undefined;
    const id = options.id ?? Math.random().toString(36).slice(2, 9);
    const base = normalizePath(options.base ?? "/");
    super(id, base);
    this.hasGeneratedId = hasGeneratedId;
    this.bindApp(this);
    this.url = State(toURL("/"));
    this.loading = State(false);
    this.root = State([], { onError() {} });
    this.socket = new SocketHub(this);
    this.head({
      base: [{ href: base === "/" ? "/" : `${base}/` }],
      meta: [
        { charset: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1.0" }
      ],
      script: [{ type: "module", src: resolveClientEntry(options.client ?? ".") }],
      ...options.index ? { js: options.index } : {}
    });
    this.browser = new BrowserAppSupport(this, this, this.root, (url, signal, error) => this.load(url, signal, error), { base, history: options.history ?? true, hasGeneratedId }, {
      onLoading: (loading) => {
        this.loading.value = loading;
      },
      onError: (error, url) => {
        if (this.onError)
          this.onError(error, url);
        else
          console.error("Yvee page transition failed");
      },
      onMount: () => {
        if (this.resources.disposed)
          this.resources = new DisposalScope;
      },
      onUnmount: () => {
        const errors = [];
        try {
          this.resources.dispose();
        } catch (error) {
          errors.push(error);
        }
        try {
          this.socket.closeAll();
        } catch (error) {
          errors.push(error);
        }
        if (errors.length)
          throw new AggregateError(errors, "Owned app resources failed to close.");
      }
    });
    this.history = {
      navigate: (path, state) => this.browser.client.navigate(path, state),
      replace: (path, state) => this.browser.client.navigate(path, state, true),
      back: () => this.browser.client.back(),
      forward: () => this.browser.client.forward()
    };
    this.makeServer = createAppServer(this, this);
  }
  Main(layout) {
    return super.Main(layout);
  }
  use(...guards) {
    return super.use(...guards);
  }
  head(value) {
    super.head(value);
    return this;
  }
  route(path) {
    return super.route(path);
  }
  error(code, controller) {
    return super.error(code, controller);
  }
  register(...controllers) {
    return super.register(...controllers);
  }
  listRoutes(transport) {
    return super.listRoutes(transport);
  }
  listPaths() {
    return super.listPaths();
  }
  renderHTML(url, options = {}) {
    return this.server()({ ...options, url });
  }
  render(options = {}) {
    const { renderer, mount } = this.browser.render(options, this.server.bind(this));
    const callable = Object.assign((request) => renderer(request), { withStatus: renderer.withStatus });
    return Object.assign(callable, {
      then: mount.then.bind(mount),
      catch: mount.catch.bind(mount),
      finally: mount.finally.bind(mount),
      app: this
    });
  }
  dispose() {
    this.browser.dispose();
  }
  server(options = {}) {
    return this.makeServer(options);
  }
}
function resolveClientEntry(client) {
  const path = client.startsWith("/") || client.startsWith(".") ? client : `/${client}`;
  return /\.js(?:[?#]|$)/i.test(path) ? path : `${path.replace(/\/+$/, "")}/index.js`;
}

// examples/yvee-bun/chat/room.ts
var chatPath = "/ws/chat";
var messageLimit = 500;

// examples/yvee-bun/chat/popup.tsx
var _init, _base, _dec;
let _ChatSocket;
_dec = [
  socketRoute(chatPath)
];

class ChatSocket extends (_base = SocketController) {
  static {
    _init = __decoratorStart(_base);
    _ChatSocket = __decorateElement(_init, 0, "ChatSocket", _dec, this);
  }
}
ChatSocket = _ChatSocket;
__runInitializers(_init, 1, _ChatSocket);
function chatPopup(hub) {
  const status = State("Connecting…");
  const offline = State(true);
  const transcript = State("");
  const messages = [];
  let socket;
  function connect() {
    if (socket?.connection && socket.connection.readyState < WebSocket.CLOSING)
      return;
    status.value = "Connecting…";
    const peer = hub.load(chatPath);
    socket = peer;
    peer.open = () => {
      offline.value = false;
      status.value = "Connected";
    };
    peer.onMessage(({ sender, text }) => {
      messages.push(sender + ": " + text);
      if (messages.length > 100)
        messages.shift();
      transcript.value = messages.join(`
`);
    }, {
      validate: (value) => typeof value === "object" && value !== null && ("sender" in value) && typeof value.sender === "string" && ("text" in value) && typeof value.text === "string"
    });
    peer.close = () => {
      if (peer !== socket)
        return;
      offline.value = true;
      status.value = "Disconnected. Reopen chat to reconnect.";
    };
  }
  return /* @__PURE__ */ jsxDEV("details", {
    class: "chat-popup",
    on: {
      toggle(event) {
        if (event.currentTarget.open)
          connect();
      }
    },
    children: [
      /* @__PURE__ */ jsxDEV("summary", {
        children: "Room chat"
      }, undefined, false, undefined, this),
      /* @__PURE__ */ jsxDEV("div", {
        class: "chat-panel",
        children: [
          /* @__PURE__ */ jsxDEV("small", {
            role: "status",
            children: status
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("pre", {
            role: "log",
            "aria-live": "polite",
            children: transcript
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("form", {
            on: {
              submit(event) {
                event.preventDefault();
                const form = event.currentTarget;
                const text = String(new FormData(form).get("message") ?? "").trim();
                if (!text || socket?.connection?.readyState !== WebSocket.OPEN)
                  return;
                socket.sendJson({ text });
                form.reset();
              }
            },
            children: [
              /* @__PURE__ */ jsxDEV("input", {
                name: "message",
                "aria-label": "Chat message",
                placeholder: "Write a message",
                maxlength: messageLimit,
                required: true
              }, undefined, false, undefined, this),
              /* @__PURE__ */ jsxDEV("button", {
                type: "submit",
                disabled: offline,
                children: "Send"
              }, undefined, false, undefined, this)
            ]
          }, undefined, true, undefined, this)
        ]
      }, undefined, true, undefined, this)
    ]
  }, undefined, true, undefined, this);
}

// examples/yvee-bun/routes/not-found.tsx
var _init2, _base2, _dec2;
let _NotFoundPage;
_dec2 = [
  error(404)
];

class NotFoundPage extends (_base2 = Page) {
  static {
    _init2 = __decoratorStart(_base2);
    _NotFoundPage = __decorateElement(_init2, 0, "NotFoundPage", _dec2, this);
  }
  head() {
    return /* @__PURE__ */ jsxDEV(Fragment, {
      children: /* @__PURE__ */ jsxDEV("title", {
        children: "Page not found · Yvee"
      }, undefined, false, undefined, this)
    }, undefined, false, undefined, this);
  }
  body() {
    return /* @__PURE__ */ jsxDEV("section", {
      class: "route-card home-card",
      children: [
        /* @__PURE__ */ jsxDEV("p", {
          class: "eyebrow",
          children: [
            "Error ",
            this.status
          ]
        }, undefined, true, undefined, this),
        /* @__PURE__ */ jsxDEV("h1", {
          children: "Page not found"
        }, undefined, false, undefined, this),
        /* @__PURE__ */ jsxDEV("p", {
          children: [
            "We couldn’t find a page at ",
            /* @__PURE__ */ jsxDEV("code", {
              children: this.path
            }, undefined, false, undefined, this),
            "."
          ]
        }, undefined, true, undefined, this),
        /* @__PURE__ */ jsxDEV("a", {
          href: "/",
          children: "Return home"
        }, undefined, false, undefined, this)
      ]
    }, undefined, true, undefined, this);
  }
}
NotFoundPage = _NotFoundPage;
__runInitializers(_init2, 1, _NotFoundPage);

// examples/yvee-bun/client-config.ts
function normalizeBasePath(value) {
  if (!value || value === "/")
    return "/";
  const segments = value.split("/").filter(Boolean);
  if (!segments.length || segments.some((segment) => segment === "." || segment === "..")) {
    throw new Error(`Invalid YVEE_BUN_BASE_PATH: ${value}`);
  }
  return `/${segments.join("/")}`;
}
var basePath = normalizeBasePath("/");
var underBase = (path) => basePath === "/" ? path : `${basePath}${path.startsWith("/") ? path : `/${path}`}`;
var client = underBase("/client");
var normalizedClient = client.startsWith("/") ? client : `/${client}`;
var clientEntry = /\.js(?:[?#]|$)/i.test(normalizedClient) ? normalizedClient : `${normalizedClient.replace(/\/+$/, "")}/index.js`;
var clientDirectory = clientEntry.slice(1, clientEntry.lastIndexOf("/"));
var clientName = clientEntry.slice(clientEntry.lastIndexOf("/") + 1).replace(/\.js(?:[?#].*)?$/i, "");

// examples/yvee-bun/routes/features.tsx
class FeaturesRoute extends Page {
  title = State("Features · Yvee Bun example");
  description = State("A second route with reactive browser head state.");
  ctr = State(0);
  head() {
    return /* @__PURE__ */ jsxDEV(Fragment, {
      children: /* @__PURE__ */ jsxDEV("meta", {
        name: "generator",
        content: "Yvee Bun example"
      }, undefined, false, undefined, this)
    }, undefined, false, undefined, this);
  }
  body() {
    return __preload("84vp8c1z"), import("./features-84vp8c1z.js");
  }
}
route("/features")(FeaturesRoute);

// examples/yvee-bun/routes/async-dom.tsx
class AsyncDOMRoute extends Page {
  head() {
    return /* @__PURE__ */ jsxDEV(Fragment, {
      children: [
        /* @__PURE__ */ jsxDEV("title", {
          children: "Async DOM · Yvee Bun example"
        }, undefined, false, undefined, this),
        /* @__PURE__ */ jsxDEV("meta", {
          name: "description",
          content: "An asynchronous custom DOM component rendered with Yvee."
        }, undefined, false, undefined, this)
      ]
    }, undefined, true, undefined, this);
  }
  body() {
    return __preload("vt5871m9"), import("./async-dom-vt5871m9.js");
  }
}
route("/async-dom")(AsyncDOMRoute);

// examples/yvee-bun/routes/dashboard.tsx
function dashboardHead(title, description) {
  return /* @__PURE__ */ jsxDEV(Fragment, {
    children: [
      /* @__PURE__ */ jsxDEV("title", {
        children: [
          title,
          " · Yvee Bun example"
        ]
      }, undefined, true, undefined, this),
      /* @__PURE__ */ jsxDEV("meta", {
        name: "description",
        content: description
      }, undefined, false, undefined, this),
      /* @__PURE__ */ jsxDEV("link", {
        rel: "stylesheet",
        href: "/styles/dashboard.css"
      }, undefined, false, undefined, this)
    ]
  }, undefined, true, undefined, this);
}

class DashboardRoute extends Page {
  regionParam = "tab";
  defaultRegion = "overview";
  rememberRegion = true;
  keepAlive = true;
  settingsDraft = "";
  notice = State(null);
  noticeTimer;
  regions = regionTree({
    overview: () => (__preload("vm7sw11v"), import("./overview-vm7sw11v.js")),
    analytics: regionLevel({
      chrome: () => (__preload("7s4fp5ke"), import("./chrome-7s4fp5ke.js")),
      default: "overview",
      views: {
        overview: () => (__preload("t0q7ry84"), import("./overview-t0q7ry84.js")),
        retention: () => (__preload("rhr1rdqy"), import("./retention-rhr1rdqy.js"))
      }
    }),
    settings: () => (__preload("5vv2qre4"), import("./settings-5vv2qre4.js"))
  });
  showNotice(next) {
    if (this.noticeTimer !== undefined) {
      clearTimeout(this.noticeTimer);
      this.noticeTimer = undefined;
    }
    this.notice.value = next;
    if (next.tone !== "success")
      return;
    const timer = setTimeout(() => {
      if (this.notice.value === next)
        this.notice.value = null;
      if (this.noticeTimer === timer)
        this.noticeTimer = undefined;
    }, 4000);
    this.noticeTimer = timer;
    this.resources.defer(() => clearTimeout(timer));
  }
  async regionWillLeave({ from }) {
    if (from === "settings" && this.settingsDraft.trim()) {
      const denial = new Error("Unsaved draft in Settings — clear it to leave.");
      denial.name = "RegionLeaveDenied";
      throw denial;
    }
  }
  regionDidEnter() {
    this.notice.value = null;
  }
  head() {
    return dashboardHead("Dashboard", "A persistent dashboard shell whose side navigator swaps lazy regions in place.");
  }
  body() {
    return __preload("g1kjwysn"), import("./shell-g1kjwysn.js");
  }
}
route("/dashboard")(DashboardRoute);

// examples/yvee-bun/routes/home.tsx
class HomeRoute extends Page {
  head() {
    return /* @__PURE__ */ jsxDEV(Fragment, {
      children: [
        /* @__PURE__ */ jsxDEV("title", {
          children: "Home · Yvee Bun example"
        }, undefined, false, undefined, this),
        /* @__PURE__ */ jsxDEV("meta", {
          name: "description",
          content: "Yvee server rendering and client navigation with Bun."
        }, undefined, false, undefined, this),
        /* @__PURE__ */ jsxDEV("link", {
          rel: "stylesheet",
          href: "/styles/home.css"
        }, undefined, false, undefined, this)
      ]
    }, undefined, true, undefined, this);
  }
  body() {
    return __preload("cj9z3a1z"), import("./home-cj9z3a1z.js");
  }
}
route("/")(HomeRoute);

// examples/yvee-bun/routes/metadata.tsx
class MetadataRoute extends Page {
  head() {
    return /* @__PURE__ */ jsxDEV(Fragment, {
      children: [
        /* @__PURE__ */ jsxDEV("title", {
          children: "SSR Data & Metadata · Yvee Bun example"
        }, undefined, false, undefined, this),
        /* @__PURE__ */ jsxDEV("meta", {
          name: "description",
          content: "Inspect rich route metadata, server-rendered request data, and a browser POST refresh."
        }, undefined, false, undefined, this),
        /* @__PURE__ */ jsxDEV("meta", {
          name: "author",
          content: "Yvee Bun example"
        }, undefined, false, undefined, this),
        /* @__PURE__ */ jsxDEV("meta", {
          name: "keywords",
          content: "Yvee, Bun, SSR, SPA, route data, metadata"
        }, undefined, false, undefined, this),
        /* @__PURE__ */ jsxDEV("meta", {
          name: "robots",
          content: "index,follow"
        }, undefined, false, undefined, this),
        /* @__PURE__ */ jsxDEV("meta", {
          name: "theme-color",
          content: "#183e3a"
        }, undefined, false, undefined, this),
        /* @__PURE__ */ jsxDEV("meta", {
          name: "color-scheme",
          content: "light"
        }, undefined, false, undefined, this),
        /* @__PURE__ */ jsxDEV("meta", {
          name: "application-name",
          content: "Yvee Field Notes"
        }, undefined, false, undefined, this),
        /* @__PURE__ */ jsxDEV("meta", {
          property: "og:type",
          content: "website"
        }, undefined, false, undefined, this),
        /* @__PURE__ */ jsxDEV("meta", {
          property: "og:site_name",
          content: "Yvee Field Notes"
        }, undefined, false, undefined, this),
        /* @__PURE__ */ jsxDEV("meta", {
          property: "og:title",
          content: "SSR Data & Metadata"
        }, undefined, false, undefined, this),
        /* @__PURE__ */ jsxDEV("meta", {
          property: "og:description",
          content: "A server-rendered payload followed by a browser POST request."
        }, undefined, false, undefined, this),
        /* @__PURE__ */ jsxDEV("meta", {
          property: "og:url",
          content: "/metadata"
        }, undefined, false, undefined, this),
        /* @__PURE__ */ jsxDEV("meta", {
          property: "og:image",
          content: "/assets/greenhouse-hero.png"
        }, undefined, false, undefined, this),
        /* @__PURE__ */ jsxDEV("meta", {
          property: "og:image:alt",
          content: "The Yvee Field Studio greenhouse"
        }, undefined, false, undefined, this),
        /* @__PURE__ */ jsxDEV("meta", {
          name: "twitter:card",
          content: "summary_large_image"
        }, undefined, false, undefined, this),
        /* @__PURE__ */ jsxDEV("meta", {
          name: "twitter:title",
          content: "SSR Data & Metadata"
        }, undefined, false, undefined, this),
        /* @__PURE__ */ jsxDEV("meta", {
          name: "twitter:description",
          content: "See what arrived through SSR and what the browser posts back."
        }, undefined, false, undefined, this),
        /* @__PURE__ */ jsxDEV("meta", {
          name: "twitter:image",
          content: "/assets/greenhouse-hero.png"
        }, undefined, false, undefined, this),
        /* @__PURE__ */ jsxDEV("link", {
          rel: "canonical",
          href: "/metadata"
        }, undefined, false, undefined, this),
        /* @__PURE__ */ jsxDEV("link", {
          rel: "preload",
          as: "image",
          href: "/assets/greenhouse-hero.png"
        }, undefined, false, undefined, this),
        /* @__PURE__ */ jsxDEV("link", {
          rel: "stylesheet",
          href: "/styles/metadata.css"
        }, undefined, false, undefined, this)
      ]
    }, undefined, true, undefined, this);
  }
  async fetch(context) {
    if (typeof window === "undefined")
      return {};
    const response = await fetch("/api/ssr-payload", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        requestId: context.data.ssr?.requestId,
        visitor: context.data.ssr?.visitor,
        path: context.url.path
      }),
      signal: context.signal
    });
    if (!response.ok)
      throw new Error(`POST /api/ssr-payload failed (${response.status})`);
    const clientPost = await response.json();
    return { clientPost };
  }
  body() {
    return __preload("74hcggfs"), import("./metadata-74hcggfs.js");
  }
}
route("/metadata")(MetadataRoute);

// examples/yvee-bun/routes/studio.tsx
var _init3, _base3, _dec3;
let _StudioRoute;
_dec3 = [
  route("/studio")
];

class StudioRoute extends (_base3 = Page) {
  static {
    _init3 = __decoratorStart(_base3);
    _StudioRoute = __decorateElement(_init3, 0, "StudioRoute", _dec3, this);
  }
  head() {
    return /* @__PURE__ */ jsxDEV(Fragment, {
      children: [
        /* @__PURE__ */ jsxDEV("title", {
          children: "Field Studio · Yvee Bun example"
        }, undefined, false, undefined, this),
        /* @__PURE__ */ jsxDEV("meta", {
          name: "description",
          content: "A visual route with a generated greenhouse hero and layered sections."
        }, undefined, false, undefined, this),
        /* @__PURE__ */ jsxDEV("link", {
          rel: "stylesheet",
          href: "/styles/studio.css"
        }, undefined, false, undefined, this),
        /* @__PURE__ */ jsxDEV("link", {
          rel: "preload",
          as: "image",
          href: "/assets/greenhouse-hero.png"
        }, undefined, false, undefined, this)
      ]
    }, undefined, true, undefined, this);
  }
  body() {
    return __preload("g8qft6n9"), import("./studio-g8qft6n9.js");
  }
}
StudioRoute = _StudioRoute;
__runInitializers(_init3, 1, _StudioRoute);

// examples/yvee-bun/routes/tasks.tsx
class TasksRoute extends Page {
  head() {
    return /* @__PURE__ */ jsxDEV(Fragment, {
      children: [
        /* @__PURE__ */ jsxDEV("title", {
          children: "Tasks · Yvee Bun example"
        }, undefined, false, undefined, this),
        /* @__PURE__ */ jsxDEV("meta", {
          name: "description",
          content: "A server-rendered task list with a small interactive control."
        }, undefined, false, undefined, this),
        /* @__PURE__ */ jsxDEV("link", {
          rel: "stylesheet",
          href: "/styles/tasks.css"
        }, undefined, false, undefined, this)
      ]
    }, undefined, true, undefined, this);
  }
  body() {
    return __preload("s23g2zhv"), import("./tasks-s23g2zhv.js");
  }
}
route("/tasks")(TasksRoute);

// examples/yvee-bun/create-app.tsx
function createDemoApp() {
  const app = new Yvee({
    history: true,
    id: "root",
    client,
    base: basePath
  });
  app.head({ css: underBase("/styles/shared.css") });
  app.onError = (error) => {
    console.error("Yvee page transition failed", error);
    window.dispatchEvent(new CustomEvent("yvee:notice", {
      detail: {
        tone: error instanceof Error && error.name === "RegionLeaveDenied" ? "warning" : "error",
        message: error instanceof Error ? error.message : String(error)
      }
    }));
  };
  app.register(HomeRoute, FeaturesRoute, StudioRoute, MetadataRoute, AsyncDOMRoute, DashboardRoute, TasksRoute, NotFoundPage, ChatSocket);
  app.Main((content) => /* @__PURE__ */ jsxDEV("main", {
    class: "app-shell",
    children: [
      /* @__PURE__ */ jsxDEV("nav", {
        class: "site-nav",
        "aria-label": "Main navigation",
        children: [
          /* @__PURE__ */ jsxDEV("a", {
            class: "site-brand",
            href: "/",
            children: "Yvee / Bun"
          }, undefined, false, undefined, this),
          /* @__PURE__ */ jsxDEV("div", {
            class: "site-nav__links",
            children: [
              /* @__PURE__ */ jsxDEV("a", {
                href: "/",
                children: "Home"
              }, undefined, false, undefined, this),
              /* @__PURE__ */ jsxDEV("a", {
                href: "/features",
                children: "Features"
              }, undefined, false, undefined, this),
              /* @__PURE__ */ jsxDEV("a", {
                href: "/studio",
                children: "Studio"
              }, undefined, false, undefined, this),
              /* @__PURE__ */ jsxDEV("a", {
                href: "/dashboard",
                children: "Dashboard"
              }, undefined, false, undefined, this),
              /* @__PURE__ */ jsxDEV("a", {
                href: "/tasks",
                children: "Tasks"
              }, undefined, false, undefined, this),
              /* @__PURE__ */ jsxDEV("a", {
                href: "/metadata",
                children: "SSR data"
              }, undefined, false, undefined, this),
              /* @__PURE__ */ jsxDEV("a", {
                href: "/async-dom",
                children: "Async DOM"
              }, undefined, false, undefined, this),
              /* @__PURE__ */ jsxDEV("a", {
                href: "/missing-page",
                children: "404 demo"
              }, undefined, false, undefined, this)
            ]
          }, undefined, true, undefined, this)
        ]
      }, undefined, true, undefined, this),
      chatPopup(app.socket),
      content
    ]
  }, undefined, true, undefined, this));
  return app;
}

// examples/yvee-bun/index.tsx
var app = createDemoApp();
var yvee_bun_default = app.render({});
export {
  app,
  yvee_bun_default as default
};
