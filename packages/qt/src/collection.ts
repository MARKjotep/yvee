import { Elem } from "./element/element.js";
import type { Elements, TagElement, TagNames } from "./query.js";

/** A stable snapshot of DOM elements with small, chainable collection helpers. */
export class ElementCollection<T extends Elements = HTMLElement> implements Iterable<T> {
  readonly elements: readonly T[];

  constructor(elements: Iterable<T> = []) {
    const snapshot: T[] = [];
    const seen = new Set<T>();
    for (const element of elements) {
      if (!seen.has(element)) { seen.add(element); snapshot.push(element); }
    }
    this.elements = snapshot;
  }

  get length(): number { return this.elements.length; }
  at(index: number): T | undefined { return this.elements.at(index); }
  get first(): T | undefined { return this.elements[0]; }
  [Symbol.iterator](): Iterator<T> { return this.elements[Symbol.iterator](); }

  filter(predicate: (element: T, index: number) => boolean): ElementCollection<T>;
  filter(selector: string): ElementCollection<T>;
  filter(test: string | ((element: T, index: number) => boolean)): ElementCollection<T> {
    return new ElementCollection(this.elements.filter((element, index) =>
      typeof test === "string" ? element.matches(test) : test(element, index)));
  }

  find<K extends TagNames>(selector: K): ElementCollection<TagElement<K>>;
  find<U extends Elements = HTMLElement>(selector: string): ElementCollection<U>;
  find(selector: string): ElementCollection<any> {
    const found: Element[] = [];
    for (const element of this.elements) {
      for (const match of element.querySelectorAll(selector)) found.push(match);
    }
    return new ElementCollection(found as any[]);
  }

  add(...classNames: string[]): this {
    const names = classNames.flatMap(name => name.trim().split(/\s+/)).filter(Boolean);
    if (names.length) for (const element of this.elements) element.classList.add(...names);
    return this;
  }
  remove(...classNames: string[]): this {
    const names = classNames.flatMap(name => name.trim().split(/\s+/)).filter(Boolean);
    if (names.length) for (const element of this.elements) element.classList.remove(...names);
    return this;
  }
  attr(name: string, value: string | number | boolean): this;
  attr(attributes: Record<string, string | number | boolean>): this;
  attr(nameOrAttributes: string | Record<string, string | number | boolean>, value?: string | number | boolean): this {
    const attributes: Record<string, unknown> = typeof nameOrAttributes === "string"
      ? { [nameOrAttributes]: value }
      : nameOrAttributes;
    for (const element of this.elements) {
      new Elem(element).attr.set(attributes);
    }
    return this;
  }
  text(): string[];
  text(value: string): this;
  text(value?: string): string[] | this {
    if (value === undefined) return this.elements.map(element => element.textContent ?? "");
    for (const element of this.elements) element.textContent = value;
    return this;
  }

  /** Wrap one item using the regular Elem API. */
  wrap(index: number): Elem<T> | undefined {
    const element = this.at(index);
    return element ? new Elem(element) : undefined;
  }
}
