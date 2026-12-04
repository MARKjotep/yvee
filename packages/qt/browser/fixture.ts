import DOMPurify from "dompurify";
import { $, $all, delegate, Elem, fadeIn, slideOut, type Elements } from "../src/index.js";

const options = {
  ALLOWED_TAGS: ["p", "strong", "em", "ul", "ol", "li", "blockquote", "br", "code"],
  ALLOWED_ATTR: [],
  ALLOW_DATA_ATTR: false,
  ALLOW_ARIA_ATTR: false,
  RETURN_DOM_FRAGMENT: true,
} as const;

function sanitize(source: string): DocumentFragment {
  return DOMPurify.sanitize(source, options) as DocumentFragment;
}

Object.assign(window, {
  qt: { $, $all, delegate, fadeIn, slideOut },
  fixture: {
    childPropsPrototypeRegression: () => {
      const host = document.createElement('div');
      document.body.append(host);
      const props = Object.defineProperty({ id: 'child-props', value: 'assigned value' }, '__proto__', {
        value: { polluted: true }, enumerable: true, writable: true, configurable: true,
      });
      const parent = new Elem(host);
      const html = parent.newChild('input', props);
      const svg = parent.newChildNS('svg', props);
      return { html: html.e, svg: svg.e };
    },
    setAttribute(element: Elements, name: string, value: unknown) {
      new Elem(element).attr.set({ [name]: value });
    },
  },
  sanitizedHTMLFixture: {
    sanitize,
    append(host: Element, position: "beforebegin" | "afterbegin" | "beforeend" | "afterend", source: string) {
      let calls = 0;
      let fragment: DocumentFragment | undefined;
      let nodes: Node[] = [];
      new Elem(host).insert(position).sanitizedHTML(source, (value) => {
        calls += 1;
        fragment = sanitize(value);
        nodes = [...fragment.childNodes];
        return fragment;
      });
      return { calls, fragment, nodes };
    },
    appendWithParserTraps(host: Element, source: string) {
      let nodes: Node[] = [];
      const restore: Array<() => void> = [];
      const trap = (target: object, key: PropertyKey) => {
        const original = Object.getOwnPropertyDescriptor(target, key);
        if (!original) return;
        if ("set" in original || "get" in original) {
          Object.defineProperty(target, key, { ...original, set() { throw new Error(`Unexpected HTML parser sink: ${String(key)}`); } });
        } else if (typeof original.value === "function") {
          Object.defineProperty(target, key, { ...original, value() { throw new Error(`Unexpected HTML parser sink: ${String(key)}`); } });
        } else return;
        restore.push(() => Object.defineProperty(target, key, original));
      };
      const fragment = sanitize(source);
      nodes = [...fragment.childNodes];
      trap(Element.prototype, "innerHTML");
      trap(Element.prototype, "insertAdjacentHTML");
      try {
        new Elem(host).insert("beforeend").sanitizedHTML(source, () => fragment);
      } finally {
        for (const undo of restore.reverse()) undo();
      }
      return nodes;
    },
    unsafe(host: Element, source: string) {
      new Elem(host).insert("beforeend").HTML(source);
    },
    unsafeHTML(host: Element, source: string) {
      new Elem(host).insert("beforeend").unsafeHTML(source);
    },
    text(host: Element, source: string) {
      new Elem(host).insert("beforeend").text(source);
    },
    insert(host: Element, position: InsertPosition, source: string, callback: (source: string) => DocumentFragment) {
      return new Elem(host).insert(position).sanitizedHTML(source, callback);
    },
  },
});

document.documentElement.dataset.ready = "yes";
