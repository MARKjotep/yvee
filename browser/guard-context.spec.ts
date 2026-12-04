import { test, expect, type Page as BrowserPage } from '@playwright/test';
import type { createApp } from './fixture/app';

declare global {
  interface Window {
    fixture: { app: ReturnType<typeof createApp> };
    guardContextEvidence?: Record<string, unknown>;
    guardSignal?: AbortSignal;
    cleanupTrace?: string[];
  }
}

async function ready(page: BrowserPage) {
  await page.goto('/a');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
}

test('runtime guard receives destination context and page resources dispose on route leave', async ({ page }) => {
  await ready(page);
  await page.evaluate(() => {
    (window.fixture.app.data as Record<string, unknown>).sharedMarker = 'browser-shared-data';
    window.cleanupTrace = [];
    window.fixture.app.use(context => {
      if (context.params.name !== 'context-check') return;
      const trace = window.cleanupTrace!;
      context.page.resources.defer(() => trace.push('page:context-check'));
      window.guardSignal = context.signal;
      window.guardContextEvidence = {
        app: context.app === window.fixture.app,
        page: context.page.params.name,
        path: context.url.path,
        search: context.url.search,
        param: context.params.name,
        sharedData: context.data.sharedMarker,
        appData: (context.app.data as Record<string, unknown>).sharedMarker,
        browser: context.server,
        aborted: context.signal.aborted,
      };
    });
    window.fixture.app.history.navigate('/context-check?source=browser');
  });

  await expect(page.locator('h1')).toHaveText('context-check');
  expect(await page.evaluate(() => window.guardContextEvidence)).toEqual({
    app: true,
    page: 'context-check',
    path: '/context-check',
    search: '?source=browser',
    param: 'context-check',
    sharedData: 'browser-shared-data',
    appData: 'browser-shared-data',
    browser: false,
    aborted: false,
  });
  expect(await page.evaluate(() => window.guardSignal?.aborted)).toBe(false);

  await page.evaluate(() => window.fixture.app.history.navigate('/b'));
  await expect(page.locator('h1')).toHaveText('b');
  expect(await page.evaluate(() => ({ aborted: window.guardSignal?.aborted, trace: window.cleanupTrace }))).toEqual({
    aborted: false,
    trace: ['page:context-check'],
  });
});

test('route leave disposes the active region and page resources', async ({ page }) => {
  await ready(page);
  await page.evaluate(() => {
    window.cleanupTrace = [];
    window.fixture.app.use(context => {
      if (context.params.name !== 'regions') return;
      const trace = window.cleanupTrace!;
      const routePage = context.page;
      routePage.resources.defer(() => trace.push('page:regions'));
      routePage.regionParam = 'tab';
      routePage.defaultRegion = 'left';
      routePage.regions = {
        left: async () => ({ default: ({ page: regionPage }) => {
          regionPage.regionResources.defer(() => trace.push('region:left'));
          return 'left region';
        } }),
        right: async () => ({ default: ({ page: regionPage }) => {
          regionPage.regionResources.defer(() => trace.push('region:right'));
          return 'right region';
        } }),
      };
      routePage.body = () => routePage.regionContent.value;
    });
    window.fixture.app.history.navigate('/regions?tab=left');
  });

  await expect(page.getByText('left region', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => window.cleanupTrace)).toEqual([]);
  expect(await page.evaluate(() => window.fixture.metrics.pages)).toBe(1);

  await page.evaluate(() => window.fixture.app.history.navigate('/b'));
  await expect(page.locator('h1')).toHaveText('b');
  expect(await page.evaluate(() => window.cleanupTrace)).toEqual([
    'region:left', 'page:regions',
  ]);
  expect(await page.evaluate(() => window.fixture.metrics.pages)).toBe(1);
});
