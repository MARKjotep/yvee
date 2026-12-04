import { describe, it, expect } from 'bun:test';
import { dom, DOM } from '../../src/dom/render/node.dom';
import { renderDom } from '../../src/dom/dom.dom';
import { Idm } from '../../src/dom/render/idm.dom';
import { validateAttribute, inlineContent } from '../../src/dom/render/trust.dom';
import { Yvee, Page, serializePayload, renderJSONScript } from '../../src/yvee';

async function renderHead(head: Parameters<Yvee['head']>[0], nonce?: string) {
  const app = new Yvee();
  app.head(head);
  app.route('/')(Page);
  return app.server()({ url: '/', ...(nonce === undefined ? {} : { nonce }) });
}

describe('rendering trust boundaries', () => {
  it('escapes untrusted text, attribute values and generated ID seeds', async () => {
    const payload = '\"><img src=x onerror=alert(1)>';
    const html = (await renderDom(new DOM('p', { title: payload, on: { click() {} } }, [payload]), payload)).ctx;
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img');
    expect(html).toContain('id="&quot;&gt;');
  });

  it('rejects executable URLs and attributes in DOM and head rendering', async () => {
    for (const value of ['javascript:alert(1)', 'JaVa\nScRiPt:alert(1)', 'vbscript:x']) {
      await expect(renderDom(new DOM('a', { href: value }, []))).rejects.toThrow('URL scheme');
      await expect(renderHead({ link: [{ href: value }] })).rejects.toThrow('URL scheme');
    }
    for (const key of ['onload', 'OnError', 'srcdoc']) {
      await expect(renderDom(new DOM('img', { [key]: 'x' }, []))).rejects.toThrow('Executable attribute');
      await expect(renderHead({ meta: [{ [key]: 'x' }] })).rejects.toThrow('Executable attribute');
    }
    await expect(renderHead({ meta: [{ 'x" onclick="x': 'x' }] })).rejects.toThrow('Invalid attribute');
    await expect(renderDom(new DOM('img', { onload: { x: 'x' } }, []))).rejects.toThrow('Executable attribute');
  });

  it('applies URL scheme policy by attribute context', () => {
    const links = ['href', 'xlink:href'];
    const safeLinks = ['/relative', '#anchor', '//example.com/x', 'https://example.com', 'mailto:a@b', 'tel:123'];
    for (const attribute of links) {
      for (const value of safeLinks) expect(() => validateAttribute(attribute, value), `${attribute} ${value}`).not.toThrow();
      for (const value of ['data:image/png;base64,YQ==', 'data:image/svg+xml,<svg/>', 'data:text/html,<p>x</p>', 'javascript:alert(1)', 'JaVa\nScRiPt:alert(1)', 'java\u0000script:alert(1)']) {
        expect(() => validateAttribute(attribute, value), `${attribute} ${value}`).toThrow();
      }
    }
    for (const value of ['/relative.png', 'https://example.com/image.png', 'data:image/png;base64,YQ==', 'data:image/gif;base64,YQ==', 'data:image/jpeg;base64,YQ==', 'data:image/webp;base64,YQ==', 'data:image/avif;base64,YQ==']) {
      expect(() => validateAttribute('src', value), value).not.toThrow();
    }
    for (const value of ['mailto:a@b', 'tel:123', 'data:text/plain,hi', 'data:image/svg+xml;base64,YQ==', 'javascript:alert(1)', 'data:image/png;base64,not+valid!']) {
      expect(() => validateAttribute('src', value), value).toThrow();
    }
    for (const attribute of ['action', 'formaction', 'poster', 'cite', 'background', 'data']) {
      for (const value of ['https://example.com/resource', '/relative', '#anchor']) expect(() => validateAttribute(attribute, value)).not.toThrow();
      expect(() => validateAttribute(attribute, 'data:image/png;base64,YQ==')).toThrow();
      expect(() => validateAttribute(attribute, 'mailto:a@b')).toThrow();
    }
    expect(() => validateAttribute('srcset', '/a.png 1x, https://example.com/b.png 2x')).not.toThrow();
    for (const value of ['/a.png 1x, javascript:alert(1) 2x', 'data:image/png;base64,YQ==', '/a.png 1x, data:image/png;base64,YQ== 2x']) {
      expect(() => validateAttribute('srcset', value)).toThrow();
    }
  });

  it('uses the strict URL scheme check for ASCII controls and malformed scheme-like values', () => {
    for (const value of ['java\tscript:alert(1)', 'java\nscript:alert(1)', 'java\rscript:alert(1)', 'java\u0000script:alert(1)']) {
      expect(() => validateAttribute('href', value), value).toThrow();
      expect(() => validateAttribute('src', value), value).toThrow();
    }
  });

  it('rejects HTML parser breakouts in both configured and TSX inline code', async () => {
    for (const value of ['</script><img src=x>', '</ScRiPt >', '<!--<script>']) {
      expect(() => inlineContent('script', value)).toThrow();
      await expect(renderHead({ script: [{ body: value }] })).rejects.toThrow('Unsafe inline');
      await expect(renderDom(new DOM('script', {}, [value]))).rejects.toThrow('Unsafe inline');
    }
    await expect(renderHead({ style: '</style><script>x</script>' })).rejects.toThrow('Unsafe inline');
    await expect(renderDom(new DOM('style', {}, ['</STYLE >']))).rejects.toThrow('Unsafe inline');
    const code = 'if (1 < 2 && 2 > 1) globalThis.ok = "yes";';
    expect((await renderDom(new DOM('script', {}, [code]))).ctx).toContain(code);
  });

  it('round trips nested bootstrap JSON and prevents closing its script', () => {
    const value = { text: '</script><script>alert("x")</script>&\u2028\u2029', nested: [{ x: '<>' }] };
    const json = serializePayload(value);
    expect(json).not.toContain('<');
    expect(JSON.parse(json)).toEqual(value);
    expect(renderJSONScript(value, { id: '"><x>', nonce: 'a"b' })).toContain('nonce="a&quot;b"');
    for (const unsupported of [undefined, { x: undefined }, { x: BigInt(1) }, { x: () => 1 }, NaN]) {
      expect(() => serializePayload(unsupported)).toThrow();
    }
    const cyclic: Record<string, unknown> = {}; cyclic.self = cyclic;
    expect(() => serializePayload(cyclic)).toThrow();
  });

  it('keeps hostile object keys as inert JSON without changing prototypes', () => {
    const value = JSON.parse('{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}}}') as Record<string, unknown>;
    const snapshot = structuredClone(value);
    const encoded = serializePayload(snapshot);
    const decoded = JSON.parse(encoded) as Record<string, unknown>;
    expect(Object.getPrototypeOf(decoded)).toBe(Object.prototype);
    expect(Object.hasOwn(decoded, '__proto__')).toBe(true);
    expect((decoded.__proto__ as { polluted: boolean }).polluted).toBe(true);
    expect(({} as { polluted?: boolean }).polluted).toBeUndefined();
  });

  it('marks the owning app on SSR JSON without changing its payload', async () => {
    const app = new Yvee({ id: 'private-root' });
    app.route('/')(Page);
    const html = await app.server()({ url: '/', data: { user: 'alice' } });
    expect(html).toContain('<script type="application/json" id="ssr" data-yvee-owner="private-root">{"user":"alice"}</script>');
  });

  it('propagates response nonces through configured and nested TSX scripts/styles', async () => {
    const elements = [await dom('script', {}, 'globalThis.ok = true'), await dom('style', {}, 'body { color: red }')];
    const html = await renderHead({ script: [{ body: '1', nonce: 'wrong' }], js: '/app.js', style: 'p {}', elements }, 'request-nonce');
    // Five scripts (default client entry, configured inline script, app.js,
    // nested TSX script, bootstrap JSON) and two styles (configured plus TSX).
    expect(html.match(/<script[^>]*nonce="request-nonce"/g)).toHaveLength(5);
    expect(html.match(/<style[^>]*nonce="request-nonce"/g)).toHaveLength(2);
    expect(html.match(/nonce="request-nonce"/g)).toHaveLength(7);
    expect(html).toContain('<script type="module" src="/index.js" nonce="request-nonce"');
    expect(html).toContain('<script nonce="request-nonce"');
    expect(html).toContain('<script src="/app.js" nonce="request-nonce"');
    expect(html).toContain('<script data-yv="root" nonce="request-nonce">globalThis.ok = true</script>');
    expect(html).toContain('<script type="application/json" id="ssr" nonce="request-nonce"');
    expect(html).toContain('<style nonce="request-nonce" data-yv="root">p {}</style>');
    expect(html).toContain('<style data-yv="root" nonce="request-nonce">body { color: red }</style>');
    expect(html).not.toContain('nonce="wrong"');
    const body = await renderDom(new DOM('main', {}, elements), new Idm('root', 0, 'body-nonce'));
    expect(body.ctx.match(/nonce="body-nonce"/g)).toHaveLength(2);
  });
});

it('assigns binding IDs to void elements with reactive attributes', async () => {
  const { State } = await import('../../src/core/core.core');
  const rendered = await renderDom(new DOM('meta', { name: 'description', content: State('text') }, []), 'head-root');
  expect(rendered.ctx).toContain('id="head-root-0"');
  expect(rendered.oz.keys).toEqual(['head-root-0']);
});
