import { Elem } from "./element/element.js";
import { ElementCollection } from "./collection.js";

export type Elements =
  | HTMLElementTagNameMap[keyof HTMLElementTagNameMap]
  | SVGElementTagNameMap[keyof SVGElementTagNameMap];
export type TagNames = keyof HTMLElementTagNameMap | keyof SVGElementTagNameMap;
export type QueryRoot = Document | Element | DocumentFragment;
export type TagElement<K extends TagNames> = K extends keyof HTMLElementTagNameMap
  ? HTMLElementTagNameMap[K]
  : K extends keyof SVGElementTagNameMap
    ? SVGElementTagNameMap[K]
    : HTMLElement;

interface CLI {
  id?: string;
  class?: string;
}

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (value === null || typeof value !== "object") return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};

function selectorValue(value: string): string {
  return value.replace(/[\0-\x1f\x7f"\\]/g, char =>
    char === "\0" ? "\ufffd" : "\\" + char.charCodeAt(0).toString(16) + " ");
}

export function $<T extends Elements = HTMLElement>(query: { id?: string; class?: string }, parent?: QueryRoot): Elem<T> | undefined;
export function $<K extends TagNames>(query: K, parent?: QueryRoot): Elem<TagElement<K>> | undefined;
export function $<T extends Elements = HTMLElement>(query: string, parent?: QueryRoot): Elem<T> | undefined;
export function $<T extends Elements = HTMLElement>(element: T): Elem<T>;
export function $<T extends Elements = HTMLElement>(arg: T | string | CLI, parent?: QueryRoot): Elem<T> | undefined {
  if (typeof arg !== "string" && !isPlainObject(arg)) return new Elem<T>(arg as T);
  const doc: ParentNode | undefined = parent ?? (typeof document === "undefined" ? undefined : document);
  if (!doc) return undefined;
  const fromQuery = (selector: string): Elem<T> | undefined => {
    const found = doc.querySelector(selector);
    return found ? new Elem<T>(found as T, selector, doc) : undefined;
  };
  if (typeof arg === "string") return fromQuery(arg);
  if (isPlainObject(arg)) {
    const query = arg as CLI;
    const selectors: string[] = [];
    if (query.id) selectors.push('[id="' + selectorValue(query.id) + '"]');
    if (query.class) {
      for (const name of query.class.trim().split(/\s+/).filter(Boolean)) {
        selectors.push('[class~="' + selectorValue(name) + '"]');
      }
    }
    if (!selectors.length) return undefined;
    return fromQuery(selectors.join(""));
  }
  return undefined;
}

export type _$<T extends Elements = HTMLElement> = Elem<T> | undefined;
export type $_<T extends Elements = HTMLElement> = Elem<T>;

export function $all<K extends TagNames>(query: K, root?: QueryRoot): ElementCollection<TagElement<K>>;
export function $all<T extends Elements = HTMLElement>(query: string, root?: QueryRoot): ElementCollection<T>;
export function $all<T extends Elements>(element: T): ElementCollection<T>;
export function $all<T extends Elements>(elements: Iterable<T>): ElementCollection<T>;
export function $all<T extends Elements = HTMLElement>(input: string | T | Iterable<T>, root?: QueryRoot): ElementCollection<T> {
  if (typeof input === "string") {
    const queryRoot = root ?? (typeof document === "undefined" ? undefined : document);
    return new ElementCollection<T>(queryRoot ? queryRoot.querySelectorAll(input) as NodeListOf<T> : []);
  }
  if (isElementLike(input)) return new ElementCollection<T>([input as T]);
  return new ElementCollection<T>(input as Iterable<T>);
}

function isElementLike(value: unknown): value is Element {
  return value !== null && typeof value === "object" && "nodeType" in value && (value as Node).nodeType === 1;
}
