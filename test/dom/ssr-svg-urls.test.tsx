import { describe, expect, it } from 'bun:test';
import { renderDom } from '../../src/dom/dom.dom';
import { DOM } from '../../src/dom/render/node.dom';

describe('SSR SVG URL attributes', () => {
  it('serializes safe href and xlink:href values with escaped attribute text', async () => {
    const rendered = await renderDom(new DOM('svg', {}, [
      new DOM('use', {
        href: '/icons.svg?name=a&b=2',
        'xlink:href': '/sprite.svg#symbol?a=1&b=2',
      }, []),
    ]));

    expect(rendered.ctx).toBe(
      '<svg><use href="/icons.svg?name=a&amp;b=2" xlink:href="/sprite.svg#symbol?a=1&amp;b=2"></use></svg>',
    );
  });

  it('rejects executable schemes in both SVG URL attributes during rendering', async () => {
    for (const attribute of ['href', 'xlink:href']) {
      for (const value of ['javascript:alert(1)', 'JaVa\nScRiPt:alert(1)', 'vbscript:x', 'data:image/png;base64,YQ==', 'data:image/svg+xml,<svg/>']) {
        await expect(renderDom(new DOM('svg', {}, [
          new DOM('use', { [attribute]: value }, []),
        ]))).rejects.toThrow('URL scheme');
      }
    }
  });

  it('rejects data links in HTML SSR while preserving mail links and raster image sources', async () => {
    for (const attribute of ['href', 'xlink:href']) {
      await expect(renderDom(new DOM('a', { [attribute]: 'data:text/html,<p>unsafe</p>' }, []))).rejects.toThrow('URL scheme');
      await expect(renderDom(new DOM('a', { [attribute]: 'mailto:user@example.test' }, []))).resolves.toMatchObject({
        ctx: expect.stringContaining(`${attribute}="mailto:user@example.test"`),
      });
    }
    await expect(renderDom(new DOM('img', { src: 'data:image/png;base64,YQ==' }, []))).resolves.toMatchObject({
      ctx: expect.stringContaining('src="data:image/png;base64,YQ=="'),
    });
    await expect(renderDom(new DOM('img', { src: 'data:image/svg+xml;base64,YQ==' }, []))).rejects.toThrow('URL scheme');
  });
});
