import { expect, test } from '@playwright/test';

const HTML_NAMESPACE = 'http://www.w3.org/1999/xhtml';
const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const XLINK_NAMESPACE = 'http://www.w3.org/1999/xlink';

test('SSR invalid nesting and SVG attributes match native HTML parsing across mount', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));

  const response = await page.request.get('/ssr-parser-parity');
  expect(response.ok()).toBe(true);
  const rawHtml = await response.text();
  expect(rawHtml).toContain('<p id="invalid-paragraph">');
  expect(rawHtml).toContain('<div id="invalid-block">block content</div>');
  expect(rawHtml).toContain('<span id="invalid-inline">inline content</span>');
  expect(rawHtml).toContain('xmlns:xlink="http://www.w3.org/1999/xlink"');
  expect(rawHtml).toContain('xlink:href="#parity-shape"');

  const rawSnapshot = await page.evaluate(({ html, htmlNS, xlinkNS }) => {
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    const root = parsed.querySelector('#ssr-parser-fixture');
    const use = parsed.querySelector('#parity-use');
    if (!root || !use) throw new Error('Raw SSR response is missing the parser fixture');
    return {
      children: Array.from(root.children, element => [element.localName, element.id]),
      paragraphText: root.querySelector('#invalid-paragraph')?.textContent?.trim(),
      blockParent: root.querySelector('#invalid-block')?.parentElement?.id,
      inlineParent: root.querySelector('#invalid-inline')?.parentElement?.id,
      emptyTrailingParagraphs: Array.from(root.children).filter(element =>
        element.localName === 'p' && element.childNodes.length === 0,
      ).length,
      svgNamespace: use.namespaceURI,
      useNamespace: use.namespaceURI,
      xlinkHref: use.getAttributeNS(xlinkNS, 'href'),
      htmlNamespace: parsed.documentElement.namespaceURI === htmlNS,
    };
  }, { html: rawHtml, htmlNS: HTML_NAMESPACE, xlinkNS: XLINK_NAMESPACE });

  expect(rawSnapshot.children).toEqual([
    ['p', 'invalid-paragraph'], ['div', 'invalid-block'], ['span', 'invalid-inline'], ['p', ''], ['div', 'svg-owner'],
  ]);
  expect(rawSnapshot.paragraphText).toBe('paragraph start');
  expect(rawSnapshot.blockParent).toBe('ssr-parser-fixture');
  expect(rawSnapshot.inlineParent).toBe('ssr-parser-fixture');
  expect(rawSnapshot.emptyTrailingParagraphs).toBe(1);
  expect(rawSnapshot.svgNamespace).toBe(SVG_NAMESPACE);
  expect(rawSnapshot.useNamespace).toBe(SVG_NAMESPACE);
  expect(rawSnapshot.xlinkHref).toBe('#parity-shape');
  expect(rawSnapshot.htmlNamespace).toBe(true);

  await page.goto('/ssr-parser-parity');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');

  const mountedSnapshot = await page.evaluate(({ xlinkNS }) => {
    const root = document.querySelector('#ssr-parser-fixture');
    const use = document.querySelector('#parity-use');
    if (!root || !use) throw new Error('Mounted parser fixture is missing');
    return {
      fixtureCount: document.querySelectorAll('#ssr-parser-fixture').length,
      children: Array.from(root.children, element => [element.localName, element.id]),
      paragraphText: root.querySelector('#invalid-paragraph')?.textContent?.trim(),
      blockParent: root.querySelector('#invalid-block')?.parentElement?.id,
      inlineParent: root.querySelector('#invalid-inline')?.parentElement?.id,
      emptyTrailingParagraphs: Array.from(root.children).filter(element =>
        element.localName === 'p' && element.childNodes.length === 0,
      ).length,
      svgNamespace: use.namespaceURI,
      useNamespace: use.namespaceURI,
      xlinkHref: use.getAttributeNS(xlinkNS, 'href'),
      instanceCounts: ['invalid-paragraph', 'invalid-block', 'invalid-inline', 'parity-svg', 'parity-shape', 'parity-use']
        .map(id => document.querySelectorAll(`#${id}`).length),
    };
  }, { xlinkNS: XLINK_NAMESPACE });

  expect(mountedSnapshot).toEqual({
    fixtureCount: 1,
    children: rawSnapshot.children,
    paragraphText: rawSnapshot.paragraphText,
    blockParent: rawSnapshot.blockParent,
    inlineParent: rawSnapshot.inlineParent,
    emptyTrailingParagraphs: rawSnapshot.emptyTrailingParagraphs,
    svgNamespace: SVG_NAMESPACE,
    useNamespace: SVG_NAMESPACE,
    xlinkHref: '#parity-shape',
    instanceCounts: [1, 1, 1, 1, 1, 1],
  });
  expect(errors).toEqual([]);
});
