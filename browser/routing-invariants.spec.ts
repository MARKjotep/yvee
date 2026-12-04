import { test, expect, type Page, type Request } from '@playwright/test';

interface FixtureWindow {
  fixture: {
    app: {
      history: { navigate(path: string): void; replace(path: string): void; back(): void; forward(): void };
      url: { value: { path: string; search: string; hash: string } };
      loading: { value: boolean };
      use(guard: (context: { url: { path: string }; signal: AbortSignal; page: unknown }) => unknown): unknown;
      onError?: (error: unknown, url: { path: string }) => void;
    };
    analyticsEvents: unknown[];
    metrics: { delayedLoaderDisposed: number; delayedLoaderReturned: number };
  };
  __staleBHeadCleanup?: Promise<void>;
  __guardErrors?: Array<{ message: string; path: string }>;
  __rejectStaleGuard?: () => void;
  __savedHeading?: Element | null;
  __savedStylesheet?: Element | null;
  __releaseStaleRedirect?: () => void;
  __releasePendingGuard?: () => void;
  __pendingGuardAborted?: () => boolean;
}

async function ready(page: Page) {
  await page.goto('/a');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  await expect(page.locator('h1').first()).toHaveText('a');
}

async function settled(page: Page, name: string) {
  await expect(page.locator('h1').first()).toHaveText(name, { timeout: 12_000 });
  await expect(page).toHaveTitle(`Route ${name}`);
  await expect.poll(() => page.evaluate(() => (window as unknown as FixtureWindow).fixture.app.loading.value)).toBe(false);
}

function waitForFixtureEvent(page: Page, name: string) {
  return page.evaluate(eventName => new Promise<void>(resolve => {
    window.addEventListener(eventName, () => resolve(), { once: true });
  }), name);
}

async function moveHistory(page: Page, direction: 'back' | 'forward') {
  const moved = page.evaluate(() => new Promise<{ address: string; path: string | null; entry: string | null }>(resolve => {
    window.addEventListener('popstate', () => resolve({
      address: `${location.pathname}${location.search}${location.hash}`,
      path: (history.state as { path?: string } | null)?.path ?? null,
      entry: (history.state as { yveeScrollEntry?: string } | null)?.yveeScrollEntry ?? null,
    }), { once: true });
  }));
  await page.evaluate(direction => (window as unknown as FixtureWindow).fixture.app.history[direction](), direction);
  return moved;
}

test('A to B to C leaves the newest valid route as the sole body, head and URL owner', async ({ page }) => {
  let release!: () => void;
  let started!: () => void;
  const blocked = new Promise<void>(resolve => { release = resolve; });
  const waiting = new Promise<void>(resolve => { started = resolve; });
  await page.route('**/gate', async route => {
    started();
    await blocked;
    await route.fulfill({ body: 'ok' });
  });

  await ready(page);
  await page.evaluate(() => (window as unknown as FixtureWindow).fixture.app.history.navigate('/slow'));
  await waiting;
  await page.evaluate(() => {
    (window as unknown as FixtureWindow).fixture.app.history.navigate('/b?tab=one');
    (window as unknown as FixtureWindow).fixture.app.history.navigate('/c?tab=two#fixture-anchor');
  });
  await settled(page, 'c');
  release();
  await expect.poll(() => page.evaluate(() => (window as unknown as FixtureWindow).fixture.metrics.delayedLoaderReturned)).toBe(1);
  // Fetch return resumes FixturePage.fetch; a frame boundary lets its caller
  // finish the post-fetch abort check and page cleanup before ownership checks.
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => resolve())));
  await expect(page).toHaveURL(/\/c\?tab=two#fixture-anchor$/);
  await expect(page).toHaveTitle('Route c');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', 'c');
  await expect(page.locator('link[rel="stylesheet"]')).toHaveAttribute('href', '/style/c.css');
  await expect(page.locator('h1').first()).toHaveText('c');
});

test('a stale stylesheet completion cannot replace the latest route metadata', async ({ page }) => {
  let release!: () => void;
  let started!: () => void;
  const blocked = new Promise<void>(resolve => { release = resolve; });
  const waiting = new Promise<void>(resolve => { started = resolve; });
  let fulfilled!: () => void;
  const routeFulfilled = new Promise<void>(resolve => { fulfilled = resolve; });
  let requestSettled!: () => void;
  const cssRequestSettled = new Promise<void>(resolve => { requestSettled = resolve; });
  const onRequestSettled = (request: Request) => {
    if (!request.url().endsWith('/style/b.css')) return;
    page.off('requestfinished', onRequestSettled);
    page.off('requestfailed', onRequestSettled);
    requestSettled();
  };
  page.on('requestfinished', onRequestSettled);
  page.on('requestfailed', onRequestSettled);
  await page.route('**/style/b.css', async route => {
    started();
    await blocked;
    try {
      await route.fulfill({ contentType: 'text/css', body: 'body { --stale-route: b; }' });
    } catch {
      // The runtime may cancel the network request when it removes the staged
      // stylesheet. The completion signal below still records resumed cleanup.
    } finally {
      fulfilled();
    }
  });

  await ready(page);
  await page.evaluate(() => (window as unknown as FixtureWindow).fixture.app.history.navigate('/b'));
  await waiting;
  await page.evaluate(() => {
    const staleLink = document.querySelector<HTMLLinkElement>('link[rel="stylesheet"][href="/style/b.css"]');
    if (!staleLink) throw new Error('The staged B stylesheet link is missing.');
    const fixtureWindow = window as unknown as FixtureWindow;
    fixtureWindow.__staleBHeadCleanup = new Promise<void>(resolve => {
      const observer = new MutationObserver(() => {
        if (staleLink.isConnected) return;
        observer.disconnect();
        resolve();
      });
      observer.observe(document.head, { childList: true, subtree: true });
      if (!staleLink.isConnected) {
        observer.disconnect();
        resolve();
      }
    });
  });
  await page.evaluate(() => (window as unknown as FixtureWindow).fixture.app.history.navigate('/c'));
  await settled(page, 'c');
  await page.evaluate(() => (window as unknown as FixtureWindow).__staleBHeadCleanup);
  release();
  // The B head cleanup has canceled its stylesheet wait and removed the staged
  // link. Then wait for the delayed network request to finish or be canceled
  // before checking that it did not regain ownership.
  await Promise.all([routeFulfilled, cssRequestSettled]);

  await expect(page.locator('link[rel="stylesheet"]')).toHaveCount(1);
  await expect(page.locator('link[rel="stylesheet"]')).toHaveAttribute('href', '/style/c.css');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', 'c');
  await expect(page).toHaveURL(/\/c$/);
  await expect(page.locator('h1').first()).toHaveText('c');
  await expect(page).toHaveTitle('Route c');
});

test('a rejected stale route guard cannot replace or report over the newest route', async ({ page }) => {
  await ready(page);
  await page.evaluate(() => {
    const fixtureWindow = window as unknown as FixtureWindow;
    const errors: Array<{ message: string; path: string }> = [];
    let rejectGuard!: (error: Error) => void;
    const blocked = new Promise<void>((_, reject) => { rejectGuard = reject; });
    fixtureWindow.__guardErrors = errors;
    fixtureWindow.__rejectStaleGuard = () => rejectGuard(new Error('stale B guard failure'));
    fixtureWindow.fixture.app.onError = (error, url) => {
      errors.push({ message: error instanceof Error ? error.message : String(error), path: url.path });
    };
    fixtureWindow.fixture.app.use(async ({ url }) => {
      if (url.path === '/b') {
        window.dispatchEvent(new Event('fixture-b-guard-started'));
        try { await blocked; }
        finally { window.dispatchEvent(new Event('fixture-b-guard-settled')); }
      }
    });
  });
  const waitingB = page.evaluate(() => new Promise<void>(resolve => {
    window.addEventListener('fixture-b-guard-started', () => resolve(), { once: true });
  }));
  const guardFinished = page.evaluate(() => new Promise<void>(resolve => {
    window.addEventListener('fixture-b-guard-settled', () => resolve(), { once: true });
  }));
  try {
    await page.evaluate(() => (window as unknown as FixtureWindow).fixture.app.history.navigate('/b'));
    await waitingB;
    await page.evaluate(() => (window as unknown as FixtureWindow).fixture.app.history.navigate('/c?tab=two#fixture-anchor'));
    await settled(page, 'c');
    await page.evaluate(() => (window as unknown as FixtureWindow).__rejectStaleGuard?.());
    await guardFinished;
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => resolve())));

    await expect(page).toHaveURL(/\/c\?tab=two#fixture-anchor$/);
    await expect(page).toHaveTitle('Route c');
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', 'c');
    await expect(page.locator('link[rel="stylesheet"]')).toHaveAttribute('href', '/style/c.css');
    await expect(page.locator('h1').first()).toHaveText('c');
    expect(await page.evaluate(() => (window as unknown as FixtureWindow).__guardErrors)).toEqual([]);

  } finally {
    await page.evaluate(() => (window as unknown as FixtureWindow).__rejectStaleGuard?.());
  }
});

test('a guard redirect to the displayed route restores URL and the correct history entry', async ({ page }) => {
  await ready(page);
  await page.evaluate(() => (window as unknown as FixtureWindow).fixture.app.history.navigate('/c?tab=two#fixture-anchor'));
  await settled(page, 'c');
  const views = await page.evaluate(() => {
    const fixtureWindow = window as unknown as FixtureWindow;
    fixtureWindow.__savedHeading = document.querySelector('h1');
    fixtureWindow.__savedStylesheet = document.querySelector('link[rel="stylesheet"]');
    return fixtureWindow.fixture.analyticsEvents.length;
  });

  const redirectCompleted = waitForFixtureEvent(page, 'current-redirect-completed');
  await page.evaluate(() => {
    const app = (window as unknown as FixtureWindow).fixture.app;
    app.use(({ url }) => {
      if (url.path !== '/rejected') return;
      window.setTimeout(() => window.dispatchEvent(new Event('current-redirect-completed')), 0);
      return { kind: 'redirect', to: '/c?tab=two#fixture-anchor' };
    });
    app.history.navigate('/rejected');
  });
  await redirectCompleted;
  await expect(page).toHaveURL(/\/c\?tab=two#fixture-anchor$/);
  await expect.poll(() => page.evaluate(() => (window as unknown as FixtureWindow).fixture.app.loading.value)).toBe(false);
  await expect.poll(() => page.evaluate(() => {
    const { path, search, hash } = (window as unknown as FixtureWindow).fixture.app.url.value;
    return { path, search, hash };
  })).toEqual({ path: '/c', search: '?tab=two', hash: '#fixture-anchor' });
  expect(await page.evaluate(() => ({
    heading: document.querySelector('h1') === (window as unknown as FixtureWindow).__savedHeading,
    stylesheet: document.querySelector('link[rel="stylesheet"]') === (window as unknown as FixtureWindow).__savedStylesheet,
  }))).toEqual({ heading: true, stylesheet: true });
  await expect(page.locator('h1')).toHaveText('c');
  expect(await page.evaluate(() => (window as unknown as FixtureWindow).fixture.analyticsEvents.length)).toBe(views);

  // The rejected push was replaced by C, so both the previous C and A remain
  // reachable and the rejected URL is absent from the forward history.
  const priorDisplayedEntry = await moveHistory(page, 'back');
  expect(priorDisplayedEntry.address).toBe('/c?tab=two#fixture-anchor');
  expect(priorDisplayedEntry.path).toBe('/c?tab=two#fixture-anchor');
  await expect(page).toHaveURL(/\/c\?tab=two#fixture-anchor$/);
  await expect(page.locator('h1')).toHaveText('c');
  const priorRouteEntry = await moveHistory(page, 'back');
  expect(priorRouteEntry.address).toBe('/a');
  await expect(page).toHaveURL(/\/a$/);
  await expect(page.locator('h1')).toHaveText('a');
  expect((await moveHistory(page, 'forward')).address).toBe('/c?tab=two#fixture-anchor');
  await expect(page).toHaveURL(/\/c\?tab=two#fixture-anchor$/);
  await expect(page.locator('h1')).toHaveText('c');
  expect((await moveHistory(page, 'forward')).address).toBe('/c?tab=two#fixture-anchor');
  await expect(page).toHaveURL(/\/c\?tab=two#fixture-anchor$/);
  await expect(page.locator('h1')).toHaveText('c');
});

test('a replaced route redirect restores the displayed slot and a stale guard redirect cannot win', async ({ page }) => {
  await ready(page);
  await page.evaluate(() => (window as unknown as FixtureWindow).fixture.app.history.navigate('/c'));
  await settled(page, 'c');
  const replaceRedirectCompleted = waitForFixtureEvent(page, 'replace-redirect-completed');
  await page.evaluate(() => {
    const fixtureWindow = window as unknown as FixtureWindow;
    const app = fixtureWindow.fixture.app;
    app.use(({ url }) => {
      if (url.path !== '/replaced') return;
      window.setTimeout(() => window.dispatchEvent(new Event('replace-redirect-completed')), 0);
      return { kind: 'redirect', to: '/c' };
    });
    app.history.replace('/replaced');
  });
  await replaceRedirectCompleted;
  await expect(page).toHaveURL(/\/c$/);
  await expect(page.locator('h1')).toHaveText('c');
  expect((await moveHistory(page, 'back')).address).toBe('/a');
  await expect(page).toHaveURL(/\/a$/);

  await page.evaluate(() => {
    const fixtureWindow = window as unknown as FixtureWindow;
    let release!: () => void;
    const blocked = new Promise<void>(resolve => { release = resolve; });
    fixtureWindow.__releaseStaleRedirect = release;
    fixtureWindow.fixture.app.use(async ({ url }) => {
      if (url.path !== '/stale-redirect') return;
      window.dispatchEvent(new Event('stale-redirect-started'));
      await blocked;
      window.setTimeout(() => window.dispatchEvent(new Event('stale-redirect-completed')), 0);
      return { kind: 'redirect', to: '/a' };
    });
  });
  const started = waitForFixtureEvent(page, 'stale-redirect-started');
  await page.evaluate(() => (window as unknown as FixtureWindow).fixture.app.history.navigate('/stale-redirect'));
  await started;
  await page.evaluate(() => (window as unknown as FixtureWindow).fixture.app.history.navigate('/c?tab=latest#fixture-anchor'));
  await settled(page, 'c');
  const staleRedirectCompleted = waitForFixtureEvent(page, 'stale-redirect-completed');
  await page.evaluate(() => (window as unknown as FixtureWindow).__releaseStaleRedirect?.());
  await staleRedirectCompleted;
  await page.evaluate(() => new Promise<void>(resolve => setTimeout(resolve, 0)));
  await expect.poll(() => page.evaluate(() => (window as unknown as FixtureWindow).fixture.app.loading.value)).toBe(false);
  await expect(page).toHaveURL(/\/c\?tab=latest#fixture-anchor$/);
  await expect.poll(() => page.evaluate(() => {
    const url = (window as unknown as FixtureWindow).fixture.app.url.value;
    return `${url.path}${url.search}${url.hash}`;
  })).toBe('/c?tab=latest#fixture-anchor');
  await expect(page.locator('h1')).toHaveText('c');
});

test('a guard redirect during back navigation replaces the rejected history slot', async ({ page }) => {
  await ready(page);
  await page.evaluate(() => (window as unknown as FixtureWindow).fixture.app.history.navigate('/b?blocked=guard'));
  await settled(page, 'b');
  await page.evaluate(() => (window as unknown as FixtureWindow).fixture.app.history.navigate('/c?displayed=latest#fixture-anchor'));
  await settled(page, 'c');
  await page.evaluate(() => {
    const app = (window as unknown as FixtureWindow).fixture.app;
    app.use(({ url }) => {
      if (url.path !== '/b') return;
      window.dispatchEvent(new Event('back-guard-started'));
      window.setTimeout(() => window.dispatchEvent(new Event('back-guard-completed')), 0);
      return { kind: 'redirect', to: '/c?displayed=latest#fixture-anchor' };
    });
  });
  const guardStarted = waitForFixtureEvent(page, 'back-guard-started');
  const guardCompleted = waitForFixtureEvent(page, 'back-guard-completed');
  const backAddress = await moveHistory(page, 'back');
  expect(['/b?blocked=guard', '/c?displayed=latest#fixture-anchor']).toContain(backAddress.address);
  await guardStarted;
  await guardCompleted;
  await page.evaluate(() => new Promise<void>(resolve => setTimeout(resolve, 0)));

  await expect(page).toHaveURL(/\/c\?displayed=latest#fixture-anchor$/);
  await expect.poll(() => page.evaluate(() => {
    const fixture = (window as unknown as FixtureWindow).fixture;
    const url = fixture.app.url.value;
    return `${url.path}${url.search}${url.hash}:${fixture.app.loading.value}`;
  })).toBe('/c?displayed=latest#fixture-anchor:false');
  await expect(page.locator('h1').first()).toHaveText('c');

  expect((await moveHistory(page, 'forward')).address).toBe('/c?displayed=latest#fixture-anchor');
  await expect(page).toHaveURL(/\/c\?displayed=latest#fixture-anchor$/);
  await expect(page.locator('h1').first()).toHaveText('c');
});

test('Back cancels a pending guard when it returns to the displayed route', async ({ page }) => {
  await ready(page);
  const initial = await page.evaluate(() => ({
    entry: (history.state as { yveeScrollEntry?: string } | null)?.yveeScrollEntry,
    views: (window as unknown as FixtureWindow).fixture.analyticsEvents.length,
  }));
  await page.evaluate(() => {
    const fixtureWindow = window as unknown as FixtureWindow;
    let release!: () => void;
    const blocked = new Promise<void>(resolve => { release = resolve; });
    fixtureWindow.__releasePendingGuard = release;
    fixtureWindow.fixture.app.use(async ({ url, signal }) => {
      if (url.path !== '/b') return;
      fixtureWindow.__pendingGuardAborted = () => signal.aborted;
      window.dispatchEvent(new Event('pending-guard-started'));
      await blocked;
      window.setTimeout(() => window.dispatchEvent(new Event('pending-guard-completed')), 0);
    });
  });

  const guardStarted = waitForFixtureEvent(page, 'pending-guard-started');
  await page.evaluate(() => (window as unknown as FixtureWindow).fixture.app.history.navigate('/b?pending=guard'));
  await guardStarted;
  expect(await page.evaluate(() => (window as unknown as FixtureWindow).__pendingGuardAborted?.())).toBe(false);

  const backAddress = await moveHistory(page, 'back');
  expect(backAddress.address).toBe('/a');
  expect(backAddress.path).toBe('/a');
  expect(backAddress.entry).toBe(initial.entry);
  await expect.poll(() => page.evaluate(() => {
    const fixtureWindow = window as unknown as FixtureWindow;
    const url = fixtureWindow.fixture.app.url.value;
    return `${url.path}${url.search}${url.hash}:${fixtureWindow.fixture.app.loading.value}`;
  })).toBe('/a:false');
  expect(await page.evaluate(() => (window as unknown as FixtureWindow).__pendingGuardAborted?.())).toBe(true);

  const guardCompleted = waitForFixtureEvent(page, 'pending-guard-completed');
  await page.evaluate(() => (window as unknown as FixtureWindow).__releasePendingGuard?.());
  await guardCompleted;
  await page.evaluate(() => new Promise<void>(resolve => setTimeout(resolve, 0)));
  await expect(page).toHaveURL(/\/a$/);
  await expect(page.locator('h1').first()).toHaveText('a');
  await expect(page).toHaveTitle('Route a');
  await expect.poll(() => page.evaluate(() => (window as unknown as FixtureWindow).fixture.app.loading.value)).toBe(false);
  expect(await page.evaluate(() => (window as unknown as FixtureWindow).fixture.analyticsEvents.length)).toBe(initial.views);
});

test('Forward to the displayed entry cancels a history route waiting for its stylesheet', async ({ page }) => {
  await ready(page);
  await page.evaluate(() => (window as unknown as FixtureWindow).fixture.app.history.navigate('/b'));
  await settled(page, 'b');
  await page.evaluate(() => (window as unknown as FixtureWindow).fixture.app.history.navigate('/c'));
  await settled(page, 'c');
  const pageViews = await page.evaluate(() => (window as unknown as FixtureWindow).fixture.analyticsEvents.length);

  let release!: () => void;
  let started!: () => void;
  let finished!: () => void;
  const blocked = new Promise<void>(resolve => { release = resolve; });
  const waiting = new Promise<void>(resolve => { started = resolve; });
  const settledRequest = new Promise<void>(resolve => { finished = resolve; });
  await page.route('**/style/b-history.css', async route => {
    started();
    try {
      await blocked;
      await route.fulfill({ contentType: 'text/css', body: 'body { --stale-history-head: b; }' });
    } catch {
      // Removing the stale staged head may cancel its stylesheet request.
    } finally {
      finished();
    }
  });
  await page.evaluate(() => {
    const app = (window as unknown as FixtureWindow).fixture.app;
    let delayNextBHead = true;
    app.use(({ url, page }) => {
      if (url.path !== '/b' || !delayNextBHead) return;
      delayNextBHead = false;
      const target = page as { head?: () => unknown | Promise<unknown> };
      const currentHead = target.head?.bind(page);
      target.head = async () => {
        const result = await currentHead?.();
        return { ...(result as Record<string, unknown>), css: '/style/b-history.css' };
      };
    });
  });

  const back = moveHistory(page, 'back');
  await waiting;
  const backAddress = await back;
  expect(backAddress.address).toBe('/b');
  await expect.poll(() => page.evaluate(() => {
    const fixtureWindow = window as unknown as FixtureWindow;
    const url = fixtureWindow.fixture.app.url.value;
    return `${url.path}${url.search}${url.hash}:${fixtureWindow.fixture.app.loading.value}`;
  })).toBe('/b:true');
  await expect(page).toHaveURL(/\/b$/);
  await expect(page.locator('h1').first()).toHaveText('c');
  await expect(page).toHaveTitle('Route c');

  const forwardAddress = await moveHistory(page, 'forward');
  expect(forwardAddress.address).toBe('/c');
  await expect.poll(() => page.evaluate(() => {
    const fixtureWindow = window as unknown as FixtureWindow;
    const url = fixtureWindow.fixture.app.url.value;
    return `${url.path}${url.search}${url.hash}:${fixtureWindow.fixture.app.loading.value}`;
  })).toBe('/c:false');

  release();
  await settledRequest;
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => resolve())));
  await expect(page).toHaveURL(/\/c$/);
  await expect(page.locator('h1').first()).toHaveText('c');
  await expect(page).toHaveTitle('Route c');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', 'c');
  await expect(page.locator('link[rel="stylesheet"]')).toHaveAttribute('href', '/style/c.css');
  expect(await page.evaluate(() => (window as unknown as FixtureWindow).fixture.analyticsEvents.length)).toBe(pageViews);
});

test('an explicit push redirect scrubs the rejected URL before adding its history entry', async ({ page }) => {
  await ready(page);
  const initial = await page.evaluate(() => ({
    length: history.length,
    entry: (history.state as { yveeScrollEntry?: string } | null)?.yveeScrollEntry,
  }));
  const redirectCompleted = waitForFixtureEvent(page, 'push-redirect-completed');
  await page.evaluate(() => {
    const app = (window as unknown as FixtureWindow).fixture.app;
    app.use(({ url }) => {
      if (url.path !== '/push-redirect') return;
      window.setTimeout(() => window.dispatchEvent(new Event('push-redirect-completed')), 0);
      return { kind: 'redirect', to: '/a', replace: false };
    });
    app.history.navigate('/push-redirect');
  });
  await redirectCompleted;
  await expect(page).toHaveURL(/\/a$/);
  expect(await page.evaluate(() => history.length)).toBe(initial.length + 2);
  expect(await page.evaluate(() => (history.state as { path?: string } | null)?.path)).toBe('/a');

  const pushedEntry = await moveHistory(page, 'back');
  expect(pushedEntry.address).toBe('/a');
  expect(pushedEntry.path).toBe('/a');
  expect(pushedEntry.entry).not.toBe(initial.entry);
  const scrubbedAttempt = await moveHistory(page, 'back');
  expect(scrubbedAttempt.address).toBe('/a');
  expect(scrubbedAttempt.path).toBe('/a');
  expect(scrubbedAttempt.entry).toBe(initial.entry);
});

test('redirects to the displayed route do not consume the budget for a later redirect chain', async ({ page }) => {
  await ready(page);
  await page.evaluate(() => {
    const fixtureWindow = window as unknown as FixtureWindow;
    const app = fixtureWindow.fixture.app;
    fixtureWindow.__guardErrors = [];
    app.onError = (error, url) => fixtureWindow.__guardErrors?.push({
      message: error instanceof Error ? error.message : String(error),
      path: url.path,
    });
    app.use(({ url }) => {
      if (url.path.startsWith('/reject-repeat-')) return { kind: 'redirect', to: '/a' };
      const chain = /^\/chain-(\d+)$/.exec(url.path);
      if (chain && Number(chain[1]) < 10) return { kind: 'redirect', to: `/chain-${Number(chain[1]) + 1}` };
      const boundary = /^\/limit-(\d+)$/.exec(url.path);
      if (boundary && Number(boundary[1]) < 10) return { kind: 'redirect', to: `/limit-${Number(boundary[1]) + 1}` };
      if (boundary) {
        window.setTimeout(() => window.dispatchEvent(new Event('budget-boundary-redirect-completed')), 0);
        return { kind: 'redirect', to: '/a' };
      }
      return undefined;
    });
  });

  for (let index = 0; index < 12; index++) {
    await page.evaluate(index => (window as unknown as FixtureWindow).fixture.app.history.navigate(`/reject-repeat-${index}`), index);
    await expect(page).toHaveURL(/\/a$/);
    await expect.poll(() => page.evaluate(() => (window as unknown as FixtureWindow).fixture.app.loading.value)).toBe(false);
  }

  const boundaryCompleted = waitForFixtureEvent(page, 'budget-boundary-redirect-completed');
  await page.evaluate(() => (window as unknown as FixtureWindow).fixture.app.history.navigate('/limit-0'));
  await boundaryCompleted;
  await expect(page).toHaveURL(/\/a$/);
  expect(await page.evaluate(() => (window as unknown as FixtureWindow).__guardErrors)).toEqual([]);

  await page.evaluate(() => (window as unknown as FixtureWindow).fixture.app.history.navigate('/chain-0'));
  await settled(page, 'chain-10');
  await expect(page).toHaveURL(/\/chain-10$/);
});

test('a cyclic guard redirect reports the bound and keeps the last committed route', async ({ page }) => {
  await ready(page);
  await page.evaluate(() => {
    const fixtureWindow = window as unknown as FixtureWindow;
    const errors: Array<{ message: string; path: string }> = [];
    fixtureWindow.__guardErrors = errors;
    fixtureWindow.fixture.app.onError = (error, url) => {
      errors.push({ message: error instanceof Error ? error.message : String(error), path: url.path });
    };
    fixtureWindow.fixture.app.use(({ url }) => {
      if (url.path === '/cycle-a') return { kind: 'redirect', to: '/cycle-b' };
      if (url.path === '/cycle-b') return { kind: 'redirect', to: '/cycle-a' };
    });
    fixtureWindow.fixture.app.history.navigate('/cycle-a');
  });

  await expect.poll(() => page.evaluate(() => (window as unknown as FixtureWindow).__guardErrors)).toContainEqual({
    message: 'Yvee redirect limit exceeded.',
    path: '/cycle-a',
  });
  await expect(page).toHaveURL(/\/a$/);
  await expect(page.locator('h1').first()).toHaveText('a');
  await expect(page).toHaveTitle('Route a');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', 'a');
});

test('an absolute external guard destination resolves on the current origin', async ({ page }) => {
  await ready(page);
  const currentOrigin = new URL(page.url()).origin;
  await page.evaluate(() => {
    const app = (window as unknown as FixtureWindow).fixture.app;
    app.use(({ url }) => url.path === '/external-redirect'
      ? { kind: 'redirect', to: 'https://example.com/external-target?from=guard#target' }
      : undefined);
    app.history.navigate('/external-redirect');
  });

  await expect(page).toHaveURL(url =>
    url.origin === currentOrigin && url.pathname === '/external-target' &&
    url.search === '?from=guard' && url.hash === '#target');
  await settled(page, 'external-target');
  await expect(page.locator('h1').first()).toHaveText('external-target');
});

