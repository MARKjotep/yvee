import { expect, test, type Page } from '@playwright/test';
import type { createApp, keyedControl, keyedItems, keyedMetrics, keyedView, setKeyedItems, setKeyedMode } from './fixture/app';

type KeyedFixture = {
  __keyedFixture: {
    app: ReturnType<typeof import('./fixture/app').createApp>;
    keyedItems: typeof import('./fixture/app').keyedItems;
    keyedSweep: typeof import('./fixture/app').keyedSweep;
    keyedMetrics: typeof import('./fixture/app').keyedMetrics;
    tableItems: typeof import('./fixture/app').tableItems;
    repairItems: typeof import('./fixture/app').repairItems;
    leftItems: typeof import('./fixture/app').leftItems;
    rightItems: typeof import('./fixture/app').rightItems;
    leftNestedItems: typeof import('./fixture/app').leftNestedItems;
    rightNestedItems: typeof import('./fixture/app').rightNestedItems;
    setKeyedItems: typeof import('./fixture/app').setKeyedItems;
    keyedView: typeof import('./fixture/app').keyedView;
    setKeyedMode: typeof import('./fixture/app').setKeyedMode;
    keyedControl: typeof import('./fixture/app').keyedControl;
  };
};

declare global {
  interface Window {
    keyedDomWrites?: number;
    keyedWriteTargets?: string[];
    __keyedOriginal?: Record<string, Element>;
    __keyedBeforeNoop?: Element[];
    keyedFirst?: Element;
    staleFactoryFlush?: Promise<void | undefined>;
    pendingSetupFlush?: Promise<void>;
    pendingSetupDone?: boolean;
    latestSetupDone?: boolean;
    removedReadyRow?: Element;
    removedReadyFlush?: Promise<void | undefined>;
    disconnectedCleanupBefore?: number;
    __keyedServerRows: Element[];
  }
}

async function openKeyed(page: Page, path = '/keyed') {
  await page.addInitScript(() => {
    const capture = () => {
      const list = document.querySelector('#keyed-list');
      if (!list || Object.hasOwn(window, '__keyedServerRows')) return;
      Object.assign(window, { __keyedServerRows: Array.from(list.children) });
      // The parser has now supplied the SSR list, but the client entry is still
      // blocked by the same parser turn. Apply the requested mismatch here,
      // not at init-script time when the list usually does not exist yet.
      if (new URLSearchParams(location.search).has('keyed-order-mismatch') && list.lastElementChild && list.firstElementChild) {
        list.insertBefore(list.lastElementChild, list.firstElementChild);
        Object.assign(window, { __keyedMismatchInjected: true });
      }
      observer.disconnect();
    };
    const observer = new MutationObserver(capture);
    observer.observe(document, { childList: true, subtree: true });
    capture();
  });
  await page.goto(path);
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
}

async function hydrationReused(page: Page) {
  return page.evaluate(() => {
    const before = (window as unknown as { __keyedServerRows: Element[] }).__keyedServerRows;
    const after = Array.from(document.querySelectorAll('#keyed-list > li'));
    return before.length > 0 && before.every((row, index) => row === after[index]);
  });
}

async function ids(page: Page) {
  return page.locator('#keyed-list > li').evaluateAll(rows => rows.map(row => row.getAttribute('data-item-id')));
}

async function setIds(page: Page, values: string[]) {
  await page.evaluate(values => (window as unknown as KeyedFixture).__keyedFixture.setKeyedItems(values.map(id => ({ id, label: String(id).toUpperCase() }))), values);
  await page.evaluate(() => (window as unknown as KeyedFixture).__keyedFixture.keyedItems.flush());
}

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  Object.assign(page, { keyedErrors: errors });
});

test.afterEach(async ({ page }) => {
  expect((page as Page & { keyedErrors: string[] }).keyedErrors).toEqual([]);
});

test('retains keyed rows, local state and lifecycle across ordered list edits', async ({ page }) => {
  await openKeyed(page);
  await expect(page.locator('#keyed-list > li')).toHaveCount(3);
  expect(await hydrationReused(page)).toBe(true);
  const initialFactories = await page.evaluate(() => (window as unknown as KeyedFixture).__keyedFixture.keyedMetrics.factories);
  expect(initialFactories).toBe(3);
  expect(await page.evaluate(() => (window as unknown as KeyedFixture).__keyedFixture.keyedMetrics.ready)).toBe(3);
  await page.locator('#keyed-list > li').evaluateAll(rows => {
    window.__keyedOriginal = Object.fromEntries(rows.map(row => [row.getAttribute('data-item-id')!, row]));
  });
  await page.locator('[data-item-id="a"] .row-local').click();
  await expect(page.locator('[data-item-id="a"] .row-local')).toHaveText('1');

  for (const next of [
    ['a', 'b', 'c', 'd'], // append
    ['a', 'x', 'b', 'c', 'd'], // middle insert
    ['a', 'x', 'c', 'd'], // remove
    ['c', 'x', 'a', 'd'], // arbitrary permutation
    ['x', 'a', 'd', 'c'], // rotation
    ['a', 'x', 'c', 'd'], // reverse rotation
  ]) {
    await setIds(page, next);
    await expect.poll(() => ids(page)).toEqual(next);
    await expect(page.locator('[data-item-id="a"] .row-local')).toHaveText('1');
  }
  // Compare node references captured in the page realm, including the one with local state.
  const identityAndState = await page.evaluate(() => ({
    a: document.querySelector('[data-item-id="a"]') === window.__keyedOriginal?.a,
    c: document.querySelector('[data-item-id="c"]') === window.__keyedOriginal?.c,
    aLocalValue: (window.__keyedOriginal?.a as HTMLElement | undefined)?.querySelector('.row-local')?.textContent,
  }));
  expect(identityAndState).toEqual({ a: true, c: true, aLocalValue: '1' });
  expect(await page.evaluate(() => (window as unknown as KeyedFixture).__keyedFixture.keyedMetrics.factories)).toBeGreaterThan(initialFactories);

  const beforeNoop = await page.evaluate(() => ({
    factories: (window as unknown as KeyedFixture).__keyedFixture.keyedMetrics.factories,
    nodes: window.__keyedBeforeNoop = Array.from(document.querySelectorAll('#keyed-list > li')),
  }));
  await setIds(page, ['a', 'x', 'c', 'd']);
  expect(await page.evaluate(() => ({
    factories: (window as unknown as KeyedFixture).__keyedFixture.keyedMetrics.factories,
    same: Array.from(document.querySelectorAll('#keyed-list > li')).every((node, index) => node === window.__keyedBeforeNoop?.[index]),
  }))).toEqual({ factories: beforeNoop.factories, same: true });

  await setIds(page, []);
  await expect(page.locator('#keyed-list > li')).toHaveCount(0);
  await setIds(page, ['b']);
  await expect(page.locator('#keyed-list > li')).toHaveCount(1);
  expect(await page.locator('#keyed-list > li .row-local').textContent()).toBe('0');
  expect(await page.evaluate(() => (window as unknown as KeyedFixture).__keyedFixture.keyedMetrics.cleanup)).toBeGreaterThan(0);

});

test('validates duplicate keys before commit and keeps the last valid DOM', async ({ page }) => {
  await openKeyed(page);
  const before = await ids(page);
  const factoriesBefore = await page.evaluate(() => (window as unknown as KeyedFixture).__keyedFixture.keyedMetrics.factories);
  const duplicateError = await page.evaluate(async () => {
    (window as unknown as KeyedFixture).__keyedFixture.setKeyedItems([{ id: 'new', label: 'first' }, { id: 'new', label: 'duplicate' }]);
    try { await (window as unknown as KeyedFixture).__keyedFixture.keyedItems.flush(); return ''; }
    catch (error) { return String(error); }
  });
  expect(duplicateError).toContain('Duplicate keyed() key');
  expect(await ids(page)).toEqual(before);
  expect(await page.evaluate(() => (window as unknown as KeyedFixture).__keyedFixture.keyedMetrics.factories)).toBe(factoriesBefore);
  const signedZeroError = await page.evaluate(async () => {
    (window as unknown as KeyedFixture).__keyedFixture.setKeyedItems([{ id: 0, label: 'zero' }, { id: -0, label: 'negative zero' }]);
    try { await (window as unknown as KeyedFixture).__keyedFixture.keyedItems.flush(); return ''; }
    catch (error) { return String(error); }
  });
  expect(signedZeroError).toContain('Duplicate keyed() key');
  expect(await ids(page)).toEqual(before);
});

test('retains and adopts type-distinct, empty and hostile keys as safe data markers', async ({ page }) => {
  await page.goto('/keyed');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  const unusual: Array<string | number> = [1, '1', '', '<img src=x onerror=alert(1)>', '\ud800'];
  await page.evaluate(keys => (window as unknown as KeyedFixture).__keyedFixture.setKeyedItems(keys.map((id, index) => ({ id, label: `row ${index}` }))), unusual);
  await page.evaluate(() => (window as unknown as KeyedFixture).__keyedFixture.keyedItems.flush());
  await expect(page.locator('#keyed-list > li')).toHaveCount(5);
  expect(await page.locator('#keyed-list .row-value').allTextContents()).toEqual([
    '{"id":1,"label":"row 0"}',
    '{"id":"1","label":"row 1"}',
    '{"id":"","label":"row 2"}',
    '{"id":"<img src=x onerror=alert(1)>","label":"row 3"}',
    '{"id":"\\ud800","label":"row 4"}',
  ]);
  expect(await page.locator('img').count()).toBe(0);
  expect(await page.evaluate(() => Object.keys(window).includes('injected'))).toBe(false);
});

test('preserves focused input selection on native moves and forced insertBefore fallback', async ({ page }) => {
  await openKeyed(page);
  const nativeAvailable = await page.evaluate(() => typeof (document.querySelector('#keyed-list') as HTMLUListElement & { moveBefore?: Function }).moveBefore === 'function');
  const native = await page.evaluate(async () => {
    const input = document.querySelector<HTMLInputElement>('[data-item-id="b"] .row-input')!;
    input.focus(); input.setSelectionRange(1, 3, 'backward');
    (window as unknown as KeyedFixture).__keyedFixture.setKeyedItems([{ id: 'a', label: 'Alpha' }, { id: 'c', label: 'Gamma' }, { id: 'b', label: 'Beta' }]);
    await (window as unknown as KeyedFixture).__keyedFixture.keyedItems.flush();
    return {
      focused: document.activeElement === input,
      start: input.selectionStart,
      end: input.selectionEnd,
      direction: input.selectionDirection,
    };
  });
  expect(native).toEqual({ focused: true, start: 1, end: 3, direction: 'backward' });

  const fallback = await page.evaluate(async () => {
    const parent = document.querySelector('#keyed-list') as HTMLUListElement & { moveBefore?: (node: Node, child: Node | null) => void };
    const input = document.querySelector<HTMLInputElement>('[data-item-id="b"] .row-input')!;
    input.focus(); input.setSelectionRange(1, 3, 'backward');
    const originalInsert = Node.prototype.insertBefore;
    let calls = 0;
    Object.defineProperty(parent, 'moveBefore', { configurable: true, value: undefined });
    Node.prototype.insertBefore = function <T extends Node>(node: T, child: Node | null) {
      if (this === parent) calls++;
      return originalInsert.call(this, node, child) as T;
    };
    (window as unknown as KeyedFixture).__keyedFixture.setKeyedItems([{ id: 'c', label: 'Gamma' }, { id: 'a', label: 'Alpha' }, { id: 'b', label: 'Beta' }]);
    await (window as unknown as KeyedFixture).__keyedFixture.keyedItems.flush();
    Node.prototype.insertBefore = originalInsert;
    delete parent.moveBefore;
    return {
      calls,
      focused: document.activeElement === input,
      start: input.selectionStart,
      end: input.selectionEnd,
      direction: input.selectionDirection,
    };
  });
  expect(fallback.calls).toBeGreaterThan(0);
  expect(fallback).toMatchObject({ focused: true, start: 1, end: 3, direction: 'backward' });

  const shadowFallback = await page.evaluate(async () => {
    const parent = document.querySelector('#keyed-list') as HTMLUListElement & { moveBefore?: (node: Node, child: Node | null) => void };
    const row = document.querySelector<HTMLElement>('[data-item-id="b"]')!;
    const host = document.createElement('span');
    row.append(host);
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = '<input aria-label="shadow focus">';
    const input = shadow.querySelector('input')!;
    input.value = 'abcd';
    input.focus(); input.setSelectionRange(1, 3, 'backward');
    const originalInsert = Node.prototype.insertBefore;
    Object.defineProperty(parent, 'moveBefore', { configurable: true, value: undefined });
    Node.prototype.insertBefore = function <T extends Node>(node: T, child: Node | null) {
      return originalInsert.call(this, node, child) as T;
    };
    (window as unknown as KeyedFixture).__keyedFixture.setKeyedItems([{ id: 'b', label: 'Beta' }, { id: 'c', label: 'Gamma' }, { id: 'a', label: 'Alpha' }]);
    await (window as unknown as KeyedFixture).__keyedFixture.keyedItems.flush();
    Node.prototype.insertBefore = originalInsert;
    delete parent.moveBefore;
    return {
      hostFocused: document.activeElement === host,
      shadowInputFocused: shadow.activeElement === input,
      start: input.selectionStart,
      end: input.selectionEnd,
      direction: input.selectionDirection,
    };
  });
  expect(shadowFallback).toEqual({ hostFocused: true, shadowInputFocused: true, start: 1, end: 3, direction: 'backward' });
  console.log(`Keyed focus check (${page.context().browser()?.browserType().name()}): native moveBefore ${nativeAvailable ? 'available' : 'unavailable'}; forced insertBefore retained focus and selection.`);
});

test('preserves a collapsed input caret across a keyed move', async ({ page }) => {
  await openKeyed(page);
  const caret = await page.evaluate(async () => {
    const input = document.querySelector<HTMLInputElement>('[data-item-id="b"] .row-input')!;
    input.focus();
    input.setSelectionRange(2, 2);
    const initialDirection = input.selectionDirection;
    (window as unknown as KeyedFixture).__keyedFixture.setKeyedItems([
      { id: 'a', label: 'Alpha' }, { id: 'c', label: 'Gamma' }, { id: 'b', label: 'Beta' },
    ]);
    await (window as unknown as KeyedFixture).__keyedFixture.keyedItems.flush();
    return {
      focused: document.activeElement === input,
      sameNode: document.querySelector('[data-item-id="b"] .row-input') === input,
      start: input.selectionStart,
      end: input.selectionEnd,
      directionPreserved: input.selectionDirection === initialDirection,
    };
  });
  expect(caret).toEqual({ focused: true, sameNode: true, start: 2, end: 2, directionPreserved: true });
});

test('keeps real canvas-stream video playback attached across a keyed move', async ({ page }) => {
  await openKeyed(page);
  const result = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    const captureStream = canvas.captureStream;
    if (typeof captureStream !== 'function' || typeof MediaStream === 'undefined') return { unsupported: true as const };
    const context = canvas.getContext('2d');
    if (!context) return { unsupported: true as const };
    canvas.width = 32;
    canvas.height = 32;
    context.fillStyle = '#24a148';
    context.fillRect(0, 0, 32, 32);
    const stream = captureStream.call(canvas, 30);
    const video = document.querySelector<HTMLVideoElement>('[data-item-id="b"] .row-video')!;
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;
    let framesPainted = 0;
    let frameHandle = 0;
    const paintFrames = () => {
      context.fillStyle = framesPainted++ % 2 ? '#24a148' : '#2780e3';
      context.fillRect(0, 0, 32, 32);
      frameHandle = requestAnimationFrame(paintFrames);
    };
    paintFrames();
    const playResult = await Promise.race([
      video.play().then(() => 'playing', error => `rejected: ${String(error)}`),
      new Promise<string>(resolve => setTimeout(() => resolve('timed out'), 3000)),
    ]);
    if (playResult !== 'playing') {
      const diagnostic = {
        playResult,
        paused: video.paused,
        readyState: video.readyState,
        videoWidth: video.videoWidth,
        videoHeight: video.videoHeight,
        framesPainted,
        streamActive: stream.active,
        tracks: stream.getTracks().map(track => ({ kind: track.kind, readyState: track.readyState, muted: track.muted })),
      };
      cancelAnimationFrame(frameHandle);
      stream.getTracks().forEach(track => track.stop());
      video.srcObject = null;
      throw new Error(`Canvas MediaStream video did not start within 3 seconds: ${JSON.stringify(diagnostic)}`);
    }
    const row = video.closest('[data-item-id="b"]');
    (window as unknown as KeyedFixture).__keyedFixture.setKeyedItems([
      { id: 'a', label: 'Alpha' }, { id: 'c', label: 'Gamma' }, { id: 'b', label: 'Beta' },
    ]);
    await (window as unknown as KeyedFixture).__keyedFixture.keyedItems.flush();
    const movedVideo = document.querySelector<HTMLVideoElement>('[data-item-id="b"] .row-video');
    const observation = {
      sameNode: movedVideo === video,
      rowIdentity: document.querySelector('[data-item-id="b"]') === row,
      connected: video.isConnected,
      paused: video.paused,
      sameStream: video.srcObject === stream,
      streamActive: stream.active,
      videoTracks: stream.getVideoTracks().length,
      framesPainted,
    };
    cancelAnimationFrame(frameHandle);
    stream.getTracks().forEach(track => track.stop());
    video.srcObject = null;
    return observation;
  });
  if ('unsupported' in result) {
    test.skip(true, 'Canvas captureStream, MediaStream, or 2D canvas is unavailable in this engine');
    return;
  }
  expect(result).toMatchObject({ sameNode: true, rowIdentity: true, connected: true, paused: false, sameStream: true, streamActive: true, videoTracks: 1 });
  expect(result.framesPainted).toBeGreaterThan(0);
});

test('resets local row state when switching keyed to plain and back', async ({ page }) => {
  await openKeyed(page);
  await page.locator('[data-item-id="a"] .row-local').click();
  await page.evaluate(() => (window as unknown as KeyedFixture).__keyedFixture.setKeyedMode('plain'));
  await page.evaluate(() => (window as unknown as KeyedFixture).__keyedFixture.keyedView.flush());
  await expect(page.locator('#keyed-list > li')).toHaveCount(3);
  await expect(page.locator('#keyed-list .row-local')).toHaveCount(0);
  await page.evaluate(() => (window as unknown as KeyedFixture).__keyedFixture.setKeyedMode('keyed'));
  await page.evaluate(() => (window as unknown as KeyedFixture).__keyedFixture.keyedView.flush());
  await expect(page.locator('#keyed-list > li .row-local')).toHaveCount(3);
  await expect(page.locator('[data-item-id="a"] .row-local')).toHaveText('0');
});

test('records deterministic 500-row retained-work evidence', async ({ page }) => {
  await openKeyed(page);
  const baseline = Array.from({ length: 500 }, (_, index) => ({ id: `row-${index}`, label: `Row ${index}` }));
  await page.evaluate(items => (window as unknown as KeyedFixture).__keyedFixture.setKeyedItems(items), baseline);
  await page.evaluate(() => (window as unknown as KeyedFixture).__keyedFixture.keyedItems.flush());
  await expect(page.locator('#keyed-list > li')).toHaveCount(500);
  await page.locator('#keyed-list > li').first().evaluate(node => Object.assign(window, { keyedFirst: node }));
  const rotated = [...baseline.slice(1), baseline[0]!];
  const evidence = await page.evaluate(async items => {
    const parent = document.querySelector('#keyed-list')!;
    let writes = 0;
    const originalInsert = Node.prototype.insertBefore;
    const originalRemove = Node.prototype.removeChild;
    const originalMoveBefore = (parent as HTMLElement & { moveBefore?: (node: Node, child: Node | null) => void }).moveBefore;
    const originalGetAttribute = Element.prototype.getAttribute;
    let rowKeyLookups = 0;
    const factories = (window as unknown as KeyedFixture).__keyedFixture.keyedMetrics.factories;
    Node.prototype.insertBefore = function <T extends Node>(node: T, child: Node | null) {
      if (this === parent) writes++;
      return originalInsert.call(this, node, child) as T;
    };
    Node.prototype.removeChild = function <T extends Node>(child: T) {
      if (this === parent) writes++;
      return originalRemove.call(this, child) as T;
    };
    if (originalMoveBefore) {
      (parent as HTMLElement & { moveBefore?: (node: Node, child: Node | null) => void }).moveBefore = function (node, child) {
        writes++;
        return originalMoveBefore.call(this, node, child);
      };
    }
    Element.prototype.getAttribute = function (name: string) {
      if (name === 'data-yv-key' && this.parentElement === parent) rowKeyLookups++;
      return originalGetAttribute.call(this, name);
    };
    const start = performance.now();
    (window as unknown as KeyedFixture).__keyedFixture.setKeyedItems(items);
    await (window as unknown as KeyedFixture).__keyedFixture.keyedItems.flush();
    const elapsed = performance.now() - start;
    Node.prototype.insertBefore = originalInsert;
    Node.prototype.removeChild = originalRemove;
    if (originalMoveBefore) (parent as HTMLElement & { moveBefore?: (node: Node, child: Node | null) => void }).moveBefore = originalMoveBefore;
    Element.prototype.getAttribute = originalGetAttribute;
    return {
      retained: document.querySelector('[data-item-id="row-0"]') === window.keyedFirst,
      factoriesUnchanged: (window as unknown as KeyedFixture).__keyedFixture.keyedMetrics.factories === factories,
      count: parent.children.length,
      writes,
      rowKeyLookups,
      elapsed,
    };
  }, rotated);
  expect(await ids(page)).toHaveLength(500);
  expect(evidence.retained).toBe(true);
  expect(evidence.factoriesUnchanged).toBe(true);
  expect(evidence.count).toBe(500);
  expect(evidence.writes).toBe(1);
  expect(evidence.rowKeyLookups).toBeLessThanOrEqual(500);
  console.log(`Keyed 500-row rotation (${page.context().browser()?.browserType().name()}): retained first row, no row factories, ${evidence.writes} direct structural calls, ${evidence.rowKeyLookups} direct row-key lookups, ${evidence.elapsed.toFixed(1)}ms. Compare T089's same-engine whole-list/per-row observations; no release timing budget.`);
});

test('replaces rows after an SSR key-order mismatch and uses the latest initial source snapshot', async ({ page }) => {
  await openKeyed(page, '/keyed?keyed-order-mismatch');
  expect(await page.evaluate(() => (window as unknown as { __keyedMismatchInjected?: boolean }).__keyedMismatchInjected)).toBe(true);
  expect(await hydrationReused(page)).toBe(false);
  await openKeyed(page, '/keyed?keyed-initial-write');
  await expect(page.locator('#keyed-list > li')).toHaveCount(1);
  await expect(page.locator('#keyed-list > li')).toHaveAttribute('data-item-id', 'initial-latest');
});

test('cancels stale factories, transfers surviving setup, and retries failed row setup', async ({ page }) => {
  await openKeyed(page);
  await page.evaluate(() => {
    (window as unknown as KeyedFixture).__keyedFixture.keyedControl.delayedFactories.add('slow');
    (window as unknown as KeyedFixture).__keyedFixture.setKeyedItems([
      { id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'slow', label: 'Slow' },
    ]);
    window.staleFactoryFlush = (window as unknown as KeyedFixture).__keyedFixture.keyedItems.flush().catch(() => undefined);
  });
  await expect.poll(() => page.evaluate(() => (window as unknown as KeyedFixture).__keyedFixture.keyedControl.factoryWaiters.has('slow'))).toBe(true);
  await page.evaluate(() => (window as unknown as KeyedFixture).__keyedFixture.setKeyedItems([
    { id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'fast', label: 'Fast' },
  ]));
  await page.evaluate(() => (window as unknown as KeyedFixture).__keyedFixture.keyedItems.flush());
  await expect(page.locator('[data-item-id="fast"]')).toHaveCount(1);
  await page.evaluate(() => (window as unknown as KeyedFixture).__keyedFixture.keyedControl.factoryWaiters.get('slow')!());
  await expect(page.locator('[data-item-id="slow"]')).toHaveCount(0);

  await page.evaluate(() => {
    (window as unknown as KeyedFixture).__keyedFixture.keyedControl.delayedReady.add('pending');
    (window as unknown as KeyedFixture).__keyedFixture.setKeyedItems([{ id: 'pending', label: 'Pending' }]);
    window.pendingSetupDone = false;
    window.pendingSetupFlush = (window as unknown as KeyedFixture).__keyedFixture.keyedItems.flush().then(() => { window.pendingSetupDone = true; });
  });
  await expect.poll(() => page.evaluate(() => (window as unknown as KeyedFixture).__keyedFixture.keyedControl.readyWaiters.has('pending'))).toBe(true);
  await page.evaluate(() => (window as unknown as KeyedFixture).__keyedFixture.setKeyedItems([
    { id: 'pending', label: 'Pending updated' }, { id: 'extra', label: 'Extra' },
  ]));
  await page.evaluate(() => {
    window.latestSetupDone = false;
    window.pendingSetupFlush = (window as unknown as KeyedFixture).__keyedFixture.keyedItems.flush().then(() => { window.latestSetupDone = true; });
  });
  await expect.poll(() => page.evaluate(() => (window as unknown as KeyedFixture).__keyedFixture.keyedItems.value.length)).toBe(2);
  expect(await page.evaluate(() => window.pendingSetupDone)).toBe(false);
  expect(await page.evaluate(() => window.latestSetupDone)).toBe(false);
  await page.evaluate(() => (window as unknown as KeyedFixture).__keyedFixture.keyedControl.readyWaiters.get('pending')!());
  await expect.poll(() => page.evaluate(() => window.pendingSetupDone)).toBe(true);
  await expect.poll(() => page.evaluate(() => window.latestSetupDone)).toBe(true);

  await page.evaluate(() => {
    (window as unknown as KeyedFixture).__keyedFixture.keyedControl.delayedReady.add('removed-ready');
    (window as unknown as KeyedFixture).__keyedFixture.setKeyedItems([{ id: 'removed-ready', label: 'Removed while ready' }]);
    window.removedReadyFlush = (window as unknown as KeyedFixture).__keyedFixture.keyedItems.flush().catch(() => undefined);
  });
  await expect.poll(() => page.evaluate(() => (window as unknown as KeyedFixture).__keyedFixture.keyedControl.readyWaiters.has('removed-ready'))).toBe(true);
  await page.evaluate(() => { window.disconnectedCleanupBefore = (window as unknown as KeyedFixture).__keyedFixture.keyedMetrics.disconnectedCleanup; });
  await page.locator('[data-item-id="removed-ready"]').evaluate(node => { window.removedReadyRow = node; });
  await page.evaluate(() => (window as unknown as KeyedFixture).__keyedFixture.setKeyedItems([]));
  await page.evaluate(() => (window as unknown as KeyedFixture).__keyedFixture.keyedItems.flush());
  await page.evaluate(() => (window as unknown as KeyedFixture).__keyedFixture.keyedControl.readyWaiters.get('removed-ready')!());
  await expect.poll(() => page.evaluate(() => (window as unknown as KeyedFixture).__keyedFixture.keyedMetrics.disconnectedCleanup - window.disconnectedCleanupBefore!)).toBe(1);
  expect(await page.evaluate(() => window.removedReadyRow?.isConnected)).toBe(false);

  await page.evaluate(() => {
    (window as unknown as KeyedFixture).__keyedFixture.keyedControl.failedReadyOnce.add('badsetup');
    (window as unknown as KeyedFixture).__keyedFixture.setKeyedItems([{ id: 'good', label: 'Good' }, { id: 'badsetup', label: 'Bad setup' }]);
  });
  const failure = await page.evaluate(async () => {
    try { await (window as unknown as KeyedFixture).__keyedFixture.keyedItems.flush(); return ''; }
    catch (error) { return String(error); }
  });
  expect(failure).toContain('keyed ready failed: badsetup');
  await expect(page.locator('[data-item-id="good"]')).toHaveCount(1);
  await expect(page.locator('[data-item-id="badsetup"]')).toHaveCount(0);
  await page.evaluate(() => (window as unknown as KeyedFixture).__keyedFixture.keyedItems.value = [...(window as unknown as KeyedFixture).__keyedFixture.keyedItems.value]);
  await page.evaluate(() => (window as unknown as KeyedFixture).__keyedFixture.keyedItems.flush());
  await expect(page.locator('[data-item-id="badsetup"]')).toHaveCount(1);
});

test('runs every row cleanup during ancestor replacement even when one cleanup throws', async ({ page }) => {
  await openKeyed(page);
  await page.evaluate(() => (window as unknown as KeyedFixture).__keyedFixture.keyedControl.cleanupThrows.add('a'));
  const before = await page.evaluate(() => (window as unknown as KeyedFixture).__keyedFixture.keyedMetrics.cleanup);
  await page.evaluate(() => (window as unknown as KeyedFixture).__keyedFixture.setKeyedMode('plain'));
  const teardownError = await page.evaluate(async () => {
    try { await (window as unknown as KeyedFixture).__keyedFixture.keyedView.flush(); return ''; }
    catch (error) {
      const messages: string[] = [];
      const collect = (value: unknown) => {
        if (value instanceof AggregateError) for (const child of value.errors) collect(child);
        else messages.push(String(value));
      };
      collect(error);
      return messages.join('\n');
    }
  });
  expect(teardownError).toContain('keyed cleanup failed: a');
  await expect(page.locator('#keyed-list > li')).toHaveCount(3);
  expect(await page.locator('#keyed-list > li').allTextContents()).toEqual(['Alpha', 'Beta', 'Gamma']);
  expect(await page.locator('#keyed-list .row-local').count()).toBe(0);
  expect(await page.evaluate(before => (window as unknown as KeyedFixture).__keyedFixture.keyedMetrics.cleanup - before, before)).toBeGreaterThanOrEqual(3);
});

test('hydrates and updates valid table rows directly under tbody', async ({ page }) => {
  await page.addInitScript(() => {
    const capture = () => {
      const body = document.querySelector('#keyed-table-body');
      if (!body || Object.hasOwn(window, '__keyedServerRows')) return;
      Object.assign(window, { __keyedServerRows: Array.from(body.children) });
      observer.disconnect();
    };
    const observer = new MutationObserver(capture);
    observer.observe(document, { childList: true, subtree: true });
    capture();
  });
  await page.goto('/keyed-table');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  const adopted = await page.evaluate(() => {
    const before = (window as unknown as { __keyedServerRows: Element[] }).__keyedServerRows;
    const body = document.querySelector('#keyed-table-body')!;
    Object.assign(window, { __keyedTableRows: before });
    return { same: before.every((row, index) => row === body.children[index]), tags: Array.from(body.children, row => row.tagName) };
  });
  expect(adopted).toEqual({ same: true, tags: ['TR', 'TR'] });
  await expect(page.locator('#keyed-table > tbody > tr')).toHaveCount(2);
  expect(await page.locator('#keyed-table > *').evaluateAll(nodes => nodes.map(node => node.tagName))).toEqual(['TBODY']);
  await page.evaluate(() => {
    const fixture = (window as unknown as KeyedFixture).__keyedFixture;
    fixture.tableItems.value = [{ id: 'two', label: 'Two updated' }, { id: 'three', label: 'Three' }];
  });
  await page.evaluate(() => (window as unknown as KeyedFixture).__keyedFixture.tableItems.flush());
  await expect(page.locator('#keyed-table-body > tr')).toHaveCount(2);
  expect(await page.locator('#keyed-table-body > tr').evaluateAll(rows => rows.map(row => row.getAttribute('data-table-id')))).toEqual(['two', 'three']);
  expect(await page.evaluate(() => document.querySelector('#keyed-table-body > tr') === (window as unknown as { __keyedTableRows: Element[] }).__keyedTableRows[1])).toBe(true);
  expect(await page.locator('#keyed-table > *').evaluateAll(nodes => nodes.map(node => node.tagName))).toEqual(['TBODY']);
});

test('keeps nested and sibling keyed roots in separate ownership scopes', async ({ page }) => {
  await page.goto('/keyed-nested');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  await expect(page.locator('#left-keyed-list > li')).toHaveCount(2);
  await expect(page.locator('#right-keyed-list > li')).toHaveCount(2);
  await page.evaluate(() => {
    const rows = (selector: string) => Array.from(document.querySelectorAll(selector));
    Object.assign(window, {
      __leftRows: rows('#left-keyed-list > li'),
      __rightRows: rows('#right-keyed-list > li'),
      __leftNested: rows('#left-keyed-list .nested-keyed-list > li'),
      __rightNested: rows('#right-keyed-list .nested-keyed-list > li'),
    });
  });
  await page.evaluate(() => {
    const fixture = (window as unknown as KeyedFixture).__keyedFixture;
    fixture.leftItems.value = [{ id: 'b', label: 'Left B updated' }, { id: 'a', label: 'Left A' }];
    fixture.rightItems.value = [{ id: 'a', label: 'Right A updated' }, { id: 'b', label: 'Right B' }, { id: 'c', label: 'Right C' }];
    fixture.leftNestedItems.value = [{ id: 'n1', label: 'Nested 1 updated' }, { id: 'n2', label: 'Nested 2' }];
    fixture.rightNestedItems.value = [{ id: 'n1', label: 'Right Nested 1 updated' }, { id: 'n3', label: 'Right Nested 3' }];
  });
  await page.evaluate(async () => {
    const fixture = (window as unknown as KeyedFixture).__keyedFixture;
    await Promise.all([fixture.leftItems.flush(), fixture.rightItems.flush(), fixture.leftNestedItems.flush(), fixture.rightNestedItems.flush()]);
  });
  const retained = await page.evaluate(() => {
    const rows = (selector: string) => Array.from(document.querySelectorAll(selector));
    const left = rows('#left-keyed-list > li');
    const right = rows('#right-keyed-list > li');
    const leftNested = rows('#left-keyed-list .nested-keyed-list > li');
    const rightNested = rows('#right-keyed-list .nested-keyed-list > li');
    const previous = window as unknown as { __leftRows: Element[]; __rightRows: Element[]; __leftNested: Element[]; __rightNested: Element[] };
    return {
      leftOrder: left.map(row => row.getAttribute('data-parent-row')),
      rightOrder: right.map(row => row.getAttribute('data-parent-row')),
      leftRetained: left[0] === previous.__leftRows[1] && left[1] === previous.__leftRows[0],
      rightRetained: right[0] === previous.__rightRows[0] && right[1] === previous.__rightRows[1],
      leftNestedRetained: leftNested[0] === previous.__leftNested[1],
      rightNestedRetained: rightNested[0] === previous.__rightNested[0],
      leftNestedIds: leftNested.map(row => row.getAttribute('data-nested-id')),
      rightNestedIds: rightNested.map(row => row.getAttribute('data-nested-id')),
      scopesSeparate: left[0] !== right[0] && leftNested[0] !== rightNested[0],
    };
  });
  expect(retained).toEqual({
    leftOrder: ['left-b', 'left-a'],
    rightOrder: ['right-a', 'right-b', 'right-c'],
    leftRetained: true,
    rightRetained: true,
    leftNestedRetained: true,
    rightNestedRetained: true,
    leftNestedIds: ['left-n1', 'left-n2', 'left-n1', 'left-n2'],
    rightNestedIds: ['right-n1', 'right-n3', 'right-n1', 'right-n3', 'right-n1', 'right-n3'],
    scopesSeparate: true,
  });
});

test('rejects browser-repaired keyed row placement before row bindings activate', async ({ page }) => {
  await page.goto('/keyed-repair');
  const errors = (page as Page & { keyedErrors: string[] }).keyedErrors;
  await expect.poll(() => errors.length).toBeGreaterThan(0);
  expect(errors.some(error => error.includes('Keyed list direct children changed or were repaired by the browser parser.'))).toBe(true);
  expect(await page.locator('#repair-table-body > tr > td[data-repair-id="repair"]').count()).toBe(1);
  expect(await page.locator('#repair-table-body > [data-repair-id="repair"]').count()).toBe(0);
  expect(await page.evaluate(() => (window as unknown as KeyedFixture).__keyedFixture.keyedMetrics.ready)).toBe(0);
  errors.length = 0;
});

test('preserves a user-edited input value set after SSR parsing and before hydration', async ({ page }) => {
  await page.addInitScript(() => {
    const capture = () => {
      const input = document.querySelector<HTMLInputElement>('[data-item-id="b"] .row-input');
      if (!input) return;
      input.value = 'typed before hydration';
      Object.assign(window, { __preHydrationInput: input });
      observer.disconnect();
    };
    const observer = new MutationObserver(capture);
    observer.observe(document, { childList: true, subtree: true });
    capture();
  });
  await page.goto('/keyed');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  const adopted = await page.evaluate(() => {
    const input = document.querySelector<HTMLInputElement>('[data-item-id="b"] .row-input')!;
    return {
      same: input === (window as unknown as { __preHydrationInput: HTMLInputElement }).__preHydrationInput,
      value: input.value,
      attribute: input.getAttribute('value'),
    };
  });
  expect(adopted).toEqual({ same: true, value: 'typed before hydration', attribute: 'Beta' });
});

test('disposes a disconnected list owner on an unrelated renderer sweep and stops its source', async ({ page }) => {
  await openKeyed(page);
  const before = await page.evaluate(() => {
    const fixture = (window as unknown as KeyedFixture).__keyedFixture;
    return { cleanup: fixture.keyedMetrics.cleanup, factories: fixture.keyedMetrics.factories };
  });
  await page.locator('#keyed-list').evaluate(node => node.remove());
  await page.evaluate(() => {
    const fixture = (window as unknown as KeyedFixture).__keyedFixture;
    fixture.keyedSweep.value++;
  });
  await page.evaluate(() => (window as unknown as KeyedFixture).__keyedFixture.keyedSweep.flush());
  await expect.poll(() => page.evaluate(() => (window as unknown as KeyedFixture).__keyedFixture.keyedMetrics.cleanup)).toBe(before.cleanup + 3);
  await page.evaluate(() => {
    const fixture = (window as unknown as KeyedFixture).__keyedFixture;
    fixture.keyedItems.value = [{ id: 'after-disconnect', label: 'After disconnect' }];
  });
  await page.evaluate(() => (window as unknown as KeyedFixture).__keyedFixture.keyedItems.flush());
  const after = await page.evaluate(() => {
    const fixture = (window as unknown as KeyedFixture).__keyedFixture;
    return { cleanup: fixture.keyedMetrics.cleanup, factories: fixture.keyedMetrics.factories };
  });
  expect(after.cleanup).toBe(before.cleanup + 3);
  expect(after.factories).toBe(before.factories);
});

// Playwright globals are declared here to keep the fixture's public test surface explicit.
declare global {
  interface Window {
    __keyedOriginal?: Record<string, Element>;
    __keyedBeforeNoop?: Element[];
    keyedFirst?: Element;
  }
}
