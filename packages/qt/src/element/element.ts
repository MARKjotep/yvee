import type { Elements } from "../query.js";
import { Eget } from "./getset.js";

type fn<E, T> = (e?: E) => T;
type AnimationKeyframes = Keyframe[] | PropertyIndexedKeyframes;
type AnimationComplete = (animation: Animation) => void;

function assignChildProps<T extends object, P extends object>(target: T, props: P) {
  const targetRecord = target as unknown as Record<PropertyKey, unknown>;
  const propsRecord = props as Record<PropertyKey, unknown>;

  for (const key of Reflect.ownKeys(props)) {
    if (!Object.prototype.propertyIsEnumerable.call(props, key)) continue;

    if (key === "__proto__") {
      Object.defineProperty(target, key, {
        value: propsRecord[key],
        writable: true,
        enumerable: true,
        configurable: true,
      });
    } else {
      targetRecord[key] = propsRecord[key];
    }
  }
}

export class Elem<T extends Elements = HTMLElement> extends Eget<T> {
  add(...className: string[]) {
    const names = className
      .flatMap((name) => name.trim().split(/\s+/))
      .filter(Boolean);
    if (names.length) this.e.classList.add(...names);
    return () => {
      if (names.length) this.e.classList.remove(...names);
    };
  }
  remove(...className: string[]) {
    const names = className
      .flatMap((name) => name.trim().split(/\s+/))
      .filter(Boolean);
    if (names.length) this.e.classList.remove(...names);
    return this;
  }
  toggle(className: string | fn<any, string>, force?: boolean) {
    let lt: string =
      typeof className != "string" ? className.apply(this) : className;
    return this.e.classList.toggle(lt, force);
  }
  /**
   * Boolean toggle
   * @param className
   * @param force
   * @returns
   */
  toggled(bool: boolean, className: string) {
    if (bool) {
      this.add(className);
    } else {
      this.remove(className);
    }
    return this;
  }
  clear() {
    this.e.classList.remove(...Array.from(this.e.classList));
    return this;
  }
  hasNode(e: Node) {
    return this.e.contains(e);
  }
  has(...classes: string[]) {
    const classList = this.e.classList;

    return classes.every((t) => classList.contains(t));
  }
  insert(position: InsertPosition) {
    const rawHTML = (...markup: string[]): Elem<T> => {
      markup.forEach((value) => {
        this.e.insertAdjacentHTML(position, value);
      });
      return this;
    };
    const sanitizedHTML = (
      source: string,
      sanitize: (source: string) => DocumentFragment,
    ): Elem<T> => {
      const positions: InsertPosition[] = [
        "beforebegin",
        "afterbegin",
        "beforeend",
        "afterend",
      ];
      if (!positions.includes(position)) {
        throw new TypeError("Unsupported insertion position");
      }
      if (typeof source !== "string") {
        throw new TypeError("HTML source must be a string");
      }
      if (typeof sanitize !== "function") {
        throw new TypeError("A synchronous sanitizer function is required");
      }

      const allowedDestinations = new Set([
        "div",
        "main",
        "section",
        "article",
        "aside",
        "header",
        "footer",
        "nav",
        "blockquote",
        "li",
        "td",
        "th",
      ]);
      const htmlNamespace = "http://www.w3.org/1999/xhtml";
      const findDestination = (): Element | null =>
        position === "afterbegin" || position === "beforeend"
          ? this.e
          : this.e.parentElement;
      const isAllowedDestination = (destination: Element | null): destination is Element =>
        !!destination &&
        destination.namespaceURI === htmlNamespace &&
        allowedDestinations.has(destination.localName.toLowerCase());

      const destination = findDestination();
      if (!isAllowedDestination(destination)) {
        throw new TypeError("Unsupported HTML insertion destination");
      }
      const view = destination.ownerDocument?.defaultView;
      const DocumentFragmentCtor = view?.DocumentFragment;
      const ShadowRootCtor = view?.ShadowRoot;
      if (typeof DocumentFragmentCtor !== "function") {
        throw new TypeError("Destination has no browser DocumentFragment constructor");
      }

      const fragment: unknown = sanitize(source);
      if (
        !(fragment instanceof DocumentFragmentCtor) ||
        fragment.constructor !== DocumentFragmentCtor ||
        (typeof ShadowRootCtor === "function" && fragment instanceof ShadowRootCtor) ||
        (fragment as Node).nodeType !== 11
      ) {
        throw new TypeError("Sanitizer must return an ordinary DocumentFragment from the destination realm");
      }

      const currentDestination = findDestination();
      if (currentDestination !== destination || !isAllowedDestination(currentDestination)) {
        throw new TypeError("HTML insertion destination changed during sanitization");
      }
      let anchor: Node | null;
      switch (position) {
        case "afterbegin":
          anchor = destination.firstChild;
          break;
        case "beforeend":
          anchor = null;
          break;
        case "beforebegin":
          anchor = this.e;
          break;
        case "afterend":
          anchor = this.e.nextSibling;
          break;
        default:
          throw new TypeError("Unsupported insertion position");
      }
      destination.insertBefore(fragment, anchor);
      return this;
    };
    return {
      /** Insert a sanitizer-produced fragment without parsing an HTML string. */
      sanitizedHTML,
      /** Insert trusted, application-authored HTML only. */
      unsafeHTML: rawHTML,
      /** @deprecated Use unsafeHTML for trusted markup, or sanitizedHTML for untrusted rich text. */
      HTML: rawHTML,
      element: (...elem: Element[]): Elem<T> => {
        elem.forEach((tt) => {
          this.e.insertAdjacentElement(position, tt);
        });
        return this;
      },
      text: (...text: string[]): Elem<T> => {
        text.forEach((tt) => {
          this.e.insertAdjacentText(position, tt);
        });
        return this;
      },
    };
  }
  is(tp: { dom?: string; class?: string | string[] }): boolean {
    const classList = this.e.classList;
    const dom_name = this.e.tagName.toLocaleLowerCase();
    const matchesTag = !tp.dom || tp.dom.toLowerCase() === dom_name;
    const classes = Array.isArray(tp.class)
      ? tp.class
      : tp.class
        ? [tp.class]
        : [];
    return matchesTag && classes.every((name) => classList.contains(name));
  }
  on(
    event: string,
    handler: (e?: any) => void,
    useCapture: boolean = false,
  ) {
    let passive = false;
    if (event.indexOf("touch") > -1) {
      passive = true;
    }
    this.e.addEventListener(event, handler, {
      capture: useCapture,
      passive: passive,
    });
    return this;
  }
  remove_on(
    event: string,
    handler: EventListenerOrEventListenerObject,
    useCapture: boolean = false,
  ) {
    this.e.removeEventListener(event, handler, useCapture);
    return this;
  }
  timed(fn: (ee?: Elem<T>) => void, timeout = 250) {
    setTimeout(() => fn(this), timeout);
    return this;
  }
  animate(keyframes: AnimationKeyframes, options?: KeyframeAnimationOptions, onComplete?: AnimationComplete): this;
  animate(keyframes: AnimationKeyframes, onComplete?: AnimationComplete): this;
  animate(
    keyframes: AnimationKeyframes,
    optionsOrOnComplete?: KeyframeAnimationOptions | AnimationComplete,
    onComplete?: AnimationComplete,
  ) {
    const options = typeof optionsOrOnComplete === "function" ? undefined : optionsOrOnComplete;
    const animation = this.e.animate(keyframes, {
      duration: 300,
      easing: "ease",
      fill: "forwards",
      ...options,
    });
    const done = typeof optionsOrOnComplete === "function" ? optionsOrOnComplete : onComplete;
    if (done) void animation.finished.then(done, () => {});
    return this;
  }
  query(query: string) {
    return this.e.querySelector<T>(query);
  }
  queryAll(query: string) {
    const QD = this.e.querySelectorAll<T>(query);
    if (QD.length) {
      return Array.from(QD).map((a) => a as T);
    }
    return [];
  }
  newChild<P>(
    element: keyof HTMLElementTagNameMap,
    props: Record<string, P> = {},
  ) {
    const dc = document.createElement(element);
    this.e.appendChild(dc);
    assignChildProps(dc, props);
    return new Elem(dc);
  }
  newChildNS<P>(
    element: keyof SVGElementTagNameMap,
    props: Record<string, P> = {},
  ) {
    const dc = document.createElementNS("http://www.w3.org/2000/svg", element);
    this.e.appendChild(dc);
    assignChildProps(dc, props);
    return new Elem(dc);
  }
  get<K extends keyof T>(property: K): T[K];
  get(property: string): unknown;
  get(property: string): unknown {
    return (this.e as unknown as Record<string, unknown>)[property];
  }
}
