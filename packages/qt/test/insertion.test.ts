import { expect, it } from "bun:test";
import { Elem, renderContent, setContentRenderer } from "../src/index.js";

it('escapes content by default and supports an explicit renderer with conditional cleanup', async () => {
  expect(await renderContent('<b>text</b>')).toEqual({ html: '&lt;b&gt;text&lt;/b&gt;' });
  const clearFirst = setContentRenderer(() => ({ html: 'first' }));
  const clearSecond = setContentRenderer((_value, parentId) => ({ html: `second:${parentId}` }));
  try {
    clearFirst();
    expect(await renderContent('value', 'parent')).toEqual({ html: 'second:parent' });
  } finally {
    clearSecond();
  }
  expect(await renderContent(null)).toEqual({ html: '' });
});

it('validates attribute values and keeps insert.text literal', () => {
  const attributes = new Map<string, string>();
  let literal = '';
  const element = new Elem({
    setAttribute(name: string, value: string) { attributes.set(name, value); },
    insertAdjacentText(_position: string, text: string) { literal += text; },
  } as unknown as HTMLElement);
  element.attr.set({ href: '/safe?x=1&y=2', title: '<img src=x>' });
  expect(attributes.get('title')).toBe('<img src=x>');
  expect(() => element.attr.set({ href: 'javascript:alert(1)' })).toThrow();
  expect(attributes.get('href')).toBe('/safe?x=1&y=2');
  expect(() => element.attr.set({ onclick: 'alert(1)' })).toThrow();
  element.insert('beforeend').text('<img src=x>');
  expect(literal).toBe('<img src=x>');
});

it('inserts sanitized fragments directly and preserves the raw HTML alias', () => {
  class Fragment {
    readonly nodeType = 11;
  }
  class ShadowRoot extends Fragment {}
  const view = { DocumentFragment: Fragment, ShadowRoot };
  const calls: Array<{ fragment: Node; anchor: Node | null }> = [];
  const anchor = {} as Node;
  const destination = {
    namespaceURI: 'http://www.w3.org/1999/xhtml',
    localName: 'section',
    ownerDocument: { defaultView: view },
    firstChild: anchor,
    insertBefore(fragment: Node, before: Node | null) {
      calls.push({ fragment, anchor: before });
      return fragment;
    },
  } as unknown as HTMLElement;
  const target = new Elem(destination);
  const fragment = new Fragment();
  expect(target.insert('afterbegin').sanitizedHTML('<b>safe</b>', (source) => {
    expect(source).toBe('<b>safe</b>');
    return fragment as unknown as DocumentFragment;
  })).toBe(target);
  expect(calls).toEqual([{ fragment, anchor }]);

  const raw: string[] = [];
  const rawTarget = new Elem({
    insertAdjacentHTML(position: string, markup: string) { raw.push(`${position}:${markup}`); },
  } as unknown as HTMLElement);
  expect(rawTarget.insert('beforeend').unsafeHTML('<b>', 'safe</b>')).toBe(rawTarget);
  expect(rawTarget.insert('beforeend').HTML('<i>legacy</i>')).toBe(rawTarget);
  expect(raw).toEqual(['beforeend:<b>', 'beforeend:safe</b>', 'beforeend:<i>legacy</i>']);
});

it('validates sanitized HTML arguments, destinations, fragments and callback mutations before insertion', () => {
  class Fragment {
    readonly nodeType = 11;
  }
  class ShadowRoot extends Fragment {}
  const view = { DocumentFragment: Fragment, ShadowRoot };
  let insertions = 0;
  const makeDestination = (localName = 'div') => ({
    namespaceURI: 'http://www.w3.org/1999/xhtml',
    localName,
    ownerDocument: { defaultView: view },
    insertBefore() { insertions++; },
  }) as unknown as HTMLElement;
  const valid = new Elem(makeDestination());
  let callbacks = 0;
  const sanitize = () => { callbacks++; return new Fragment() as unknown as DocumentFragment; };

  expect(() => valid.insert('beforeend').sanitizedHTML('input', undefined as never)).toThrow(TypeError);
  expect(() => valid.insert('beforeend').sanitizedHTML('input', (() => '<b>x</b>') as never)).toThrow(TypeError);
  expect(() => valid.insert('beforeend').sanitizedHTML('input', (() => Promise.resolve(new Fragment())) as never)).toThrow(TypeError);
  expect(() => valid.insert('beforeend').sanitizedHTML('input', (() => new ShadowRoot()) as never)).toThrow(TypeError);
  expect(() => new Elem(makeDestination('script')).insert('beforeend').sanitizedHTML('input', sanitize)).toThrow(TypeError);
  expect(callbacks).toBe(0);

  const target = makeDestination();
  const parent = makeDestination();
  Object.defineProperty(target, 'parentElement', { value: parent, configurable: true });
  const outer = new Elem(target);
  expect(() => outer.insert('beforebegin').sanitizedHTML('input', () => {
    Object.defineProperty(target, 'parentElement', { value: null, configurable: true });
    return new Fragment() as unknown as DocumentFragment;
  })).toThrow(TypeError);
  expect(insertions).toBe(0);
});
