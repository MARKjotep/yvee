import { expect, test, type Page } from '@playwright/test';

type RoutePairStyle = { href: string; media: string; disabled: boolean; node: number; sheet: number | null };
type RoutePairSample = { phase: string; body: string | null; title: string; description: string | null; stylesheet: string | null; styles: RoutePairStyle[]; color: string };
type RoutePairWindow = Window & { routePairSamples?: RoutePairSample[]; routePairPhase?: string; routePairBeforeFailure?: RoutePairSample; stopRoutePairSamples?: () => void };

declare global {
  interface Window {
    fixture: {
      app: {
        history: { navigate(path: string): unknown };
        loading: { value: boolean };
        onError?: (error: unknown) => void;
      };
    };
  }
}

async function settle(page: Page, route: string) {
  await expect(page.locator('h1')).toHaveText(route);
  await expect.poll(() => page.evaluate(() => window.fixture.app.loading.value)).toBe(false);
}

test('samples a paired route body and head and restores the pair after a failed binding', async ({ page }) => {
  let releaseB!: () => void;
  let requestB!: () => void;
  const bGate = new Promise<void>(resolve => { releaseB = resolve; });
  const bStarted = new Promise<void>(resolve => { requestB = resolve; });
  const styleRequests = new Map<string, number>();
  let aRequestCount = 0;
  let releaseStalledA!: () => void;
  let stallA = false;
  const stalledA = new Promise<void>(resolve => { releaseStalledA = resolve; });
  await page.route('**/style/a.css', async route => {
    aRequestCount++;
    if (stallA) await stalledA;
    return route.fulfill({ contentType: 'text/css', headers: { 'cache-control': 'no-store' }, body: 'body { margin: 8px } h1 { color: rgb(161, 0, 0); }' });
  });
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.pathname.startsWith('/style/')) styleRequests.set(url.pathname, (styleRequests.get(url.pathname) ?? 0) + 1);
  });
  await page.route('**/style/b.css', async route => {
    requestB();
    await bGate;
    await route.fulfill({ contentType: 'text/css', body: 'h1 { color: rgb(0, 128, 0); }' });
  });
  await page.goto('/a');
  await settle(page, 'a');
  await page.evaluate(() => {
    const target = window as RoutePairWindow;
    target.routePairSamples = [];
    target.routePairPhase = 'pending-b';
    const identities = new WeakMap<object, number>();
    let nextIdentity = 1;
    const identity = (value: object) => {
      let id = identities.get(value);
      if (id === undefined) { id = nextIdentity++; identities.set(value, id); }
      return id;
    };
    let active = true;
    target.stopRoutePairSamples = () => { active = false; };
    const takeSample = (phase = target.routePairPhase ?? 'unlabeled'): RoutePairSample => {
      const links = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'));
      const styles = links.map(link => ({
        href: link.getAttribute('href') ?? '',
        media: link.sheet?.media.mediaText ?? link.getAttribute('media') ?? '',
        disabled: link.sheet?.disabled ?? link.hasAttribute('disabled'),
        node: identity(link),
        sheet: link.sheet ? identity(link.sheet) : null,
      }));
      const effective = links.find(link => link.sheet && !link.sheet.disabled && link.sheet.media.mediaText !== 'not all');
      return {
        phase,
        body: document.querySelector('h1')?.textContent ?? null,
        title: document.title,
        description: document.querySelector<HTMLMetaElement>('meta[name="description"]')?.content ?? null,
        stylesheet: effective?.getAttribute('href') ?? null,
        styles,
        color: document.querySelector('h1') ? getComputedStyle(document.querySelector('h1')!).color : '',
      };
    };
    const sample = () => requestAnimationFrame(() => {
      target.routePairSamples!.push(takeSample());
      if (active) sample();
    });
    sample();
  });

  await page.evaluate(() => window.fixture.app.history.navigate('/b'));
  await bStarted;
  await expect(page.locator('h1')).toHaveText('a');
  await expect(page).toHaveTitle('Route a');
  await expect.poll(() => page.locator('h1').evaluate(node => getComputedStyle(node).color)).toBe('rgb(161, 0, 0)');
  releaseB();
  await settle(page, 'b');
  await page.evaluate(() => { (window as RoutePairWindow).routePairPhase = 'committed-b'; });

  for (const route of ['c', 'a', 'b', 'a']) {
    await page.evaluate(route => { (window as RoutePairWindow).routePairPhase = `committed-${route}`; }, route);
    await page.evaluate(path => window.fixture.app.history.navigate(path), `/${route}`);
    await settle(page, route);
  }

  const aRequestsBeforeFailure = aRequestCount;
  stallA = true;
  await page.evaluate(() => {
    const target = window as RoutePairWindow;
    target.routePairPhase = 'rollback-a';
    let nextIdentity = 1;
    Object.assign(target, { routePairBeforeFailure: undefined });
    // The sampler's IDs are page-local; compare exact node/sheet IDs through a stable expando.
    const saved = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')).find(link => link.getAttribute('href') === '/style/a.css')!;
    const id = (value: object) => {
      const key = Symbol.for('yvee.routePairIdentity');
      const item = value as Record<PropertyKey, unknown>;
      if (!item[key]) item[key] = nextIdentity++;
      return item[key] as number;
    };
    const styles = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')).map(link => ({ href: link.getAttribute('href') ?? '', media: link.sheet?.media.mediaText ?? '', disabled: link.sheet?.disabled ?? false, node: id(link), sheet: link.sheet ? id(link.sheet) : null }));
    target.routePairBeforeFailure = { phase: 'before-failure', body: 'a', title: document.title, description: document.querySelector<HTMLMetaElement>('meta[name="description"]')?.content ?? null, stylesheet: '/style/a.css', styles, color: getComputedStyle(document.querySelector('h1')!).color };
    const errors: unknown[] = [];
    window.fixture.app.onError = error => errors.push(error);
    Object.assign(window, { routeCommitErrors: errors });
    window.fixture.app.history.navigate('/badready');
  });
  await expect.poll(() => page.evaluate(() => (window as unknown as { routeCommitErrors: unknown[] }).routeCommitErrors.length)).toBe(1);
  await settle(page, 'a');
  const rollbackIdentity = await page.evaluate(() => {
    const target = window as RoutePairWindow;
    const key = Symbol.for('yvee.routePairIdentity');
    const id = (value: object) => (value as Record<PropertyKey, unknown>)[key];
    const link = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')).find(item => item.getAttribute('href') === '/style/a.css')!;
    return { node: id(link), sheet: link.sheet ? id(link.sheet) : null, active: !!link.sheet && !link.sheet.disabled && link.sheet.media.mediaText !== 'not all', before: target.routePairBeforeFailure };
  });
  releaseStalledA();
  await page.evaluate(() => (window as RoutePairWindow).stopRoutePairSamples?.());

  const samples = await page.evaluate(() => (window as RoutePairWindow).routePairSamples ?? []);
  expect(samples.length).toBeGreaterThan(0);
  expect(new Set(samples.map(sample => sample.body).filter(Boolean))).toEqual(new Set(['a', 'b', 'c']));
  expect(samples.some(sample => sample.phase === 'pending-b' && sample.body === 'a')).toBe(true);
  expect(samples.some(sample => sample.phase === 'committed-b' && sample.body === 'b')).toBe(true);
  expect(samples.some(sample => sample.phase === 'committed-c' && sample.body === 'c')).toBe(true);
  expect(samples.some(sample => sample.phase === 'rollback-a' && sample.body === 'a')).toBe(true);
  expect(samples.filter(sample => sample.body !== null).every(sample =>
    sample.title === `Route ${sample.body}` &&
    sample.description === sample.body &&
    sample.stylesheet === `/style/${sample.body}.css` &&
    sample.styles.filter(style => !style.disabled && style.media !== 'not all').map(style => style.href).join(',') === `/style/${sample.body}.css` &&
    sample.color === ({ a: 'rgb(161, 0, 0)', b: 'rgb(0, 128, 0)', c: 'rgb(0, 0, 161)', badready: 'rgb(0, 0, 0)' } as Record<string, string>)[sample.body!]), JSON.stringify(samples)).toBe(true);
  await expect(page).toHaveTitle('Route a');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', 'a');
  await expect(page.locator('link[rel="stylesheet"]')).toHaveAttribute('href', '/style/a.css');
  expect(rollbackIdentity.active).toBe(true);
  expect(rollbackIdentity.node).toBe(rollbackIdentity.before?.styles.find(style => style.href === '/style/a.css')?.node);
  expect(rollbackIdentity.sheet).toBe(rollbackIdentity.before?.styles.find(style => style.href === '/style/a.css')?.sheet);
  expect(aRequestCount).toBe(aRequestsBeforeFailure);
  expect(styleRequests.get('/style/a.css')).toBe(aRequestsBeforeFailure);
});

test('late outgoing stylesheet changes remain parked through failed bind and supersession', async ({ page }) => {
  type Gate = { started: Promise<void>; start(): void; wait: Promise<void>; release(): void };
  const makeGate = (): Gate => {
    let start!: () => void;
    let release!: () => void;
    return {
      started: new Promise<void>(resolve => { start = resolve; }),
      start: () => start(),
      wait: new Promise<void>(resolve => { release = resolve; }),
      release: () => release(),
    };
  };
  const gates: Gate[] = [];
  await page.route('**/ready-gate', async route => {
    const gate = gates.shift();
    if (!gate) return route.continue();
    gate.start();
    await gate.wait;
    return route.fulfill({ body: 'released' });
  });
  const lateGates = new Map<string, Gate>();
  for (const name of ['a-late', 'a-superlate']) {
    const gate = makeGate();
    lateGates.set(name, gate);
    await page.route(`**/style/${name}.css`, async route => {
      gate.start();
      await gate.wait;
      return route.fulfill({ contentType: 'text/css', headers: { 'cache-control': 'no-store' }, body: 'h1 { color: rgb(161, 0, 0); }' });
    });
  }

  await page.goto('/a');
  await settle(page, 'a');
  await page.evaluate(() => {
    const errors: unknown[] = [];
    window.fixture.app.onError = error => errors.push(error);
    Object.assign(window, { routeCommitErrors: errors });
  });
  const failGate = makeGate();
  gates.push(failGate);
  await page.evaluate(() => window.fixture.app.history.navigate('/slowreadybad'));
  await failGate.started;
  await expect(page.locator('h1')).toHaveText('slowreadybad');
  await expect.poll(() => page.locator('h1').evaluate(node => getComputedStyle(node).color)).toBe('rgb(0, 128, 0)');

  const outgoing = await page.locator('link[rel="stylesheet"][href="/style/a.css"]').evaluate(node => {
    const key = Symbol.for('yvee.lateStyleNode');
    const item = node as HTMLLinkElement & Record<PropertyKey, unknown>;
    item[key] = 17;
    return { node: item[key], sheet: item.sheet };
  });
  await page.locator('link[rel="stylesheet"][href="/style/a.css"]').evaluate(node => {
    const link = node as HTMLLinkElement;
    link.media = 'screen';
    link.href = '/style/a-late.css';
  });
  await lateGates.get('a-late')!.started;
  expect(await page.locator('h1').evaluate(node => getComputedStyle(node).color)).toBe('rgb(0, 128, 0)');
  lateGates.get('a-late')!.release();
  await expect.poll(() => page.locator('link[rel="stylesheet"][href="/style/a-late.css"]').evaluate(node => {
    const link = node as HTMLLinkElement;
    return !!link.sheet && link.sheet.disabled && link.sheet.media.mediaText === 'not all';
  })).toBe(true);
  await expect.poll(() => page.locator('h1').evaluate(node => getComputedStyle(node).color)).toBe('rgb(0, 128, 0)');
  failGate.release();
  await expect.poll(() => page.evaluate(() => (window as unknown as { routeCommitErrors: unknown[] }).routeCommitErrors.length)).toBe(1);
  await settle(page, 'a');
  await expect(page.locator('h1')).toHaveCSS('color', 'rgb(161, 0, 0)');
  const restored = await page.locator('link[rel="stylesheet"][href="/style/a-late.css"]').evaluate(node => {
    const link = node as HTMLLinkElement & Record<PropertyKey, unknown>;
    return {
      node: link[Symbol.for('yvee.lateStyleNode')],
      sameNode: link[Symbol.for('yvee.lateStyleNode')] === 17,
      media: link.sheet?.media.mediaText,
      disabled: link.sheet?.disabled,
      href: link.sheet?.href,
      connected: link.isConnected,
    };
  });
  expect(restored).toEqual({ node: 17, sameNode: true, media: 'screen', disabled: false, href: expect.stringContaining('/style/a-late.css'), connected: true });

  const supersededGate = makeGate();
  gates.push(supersededGate);
  await page.evaluate(() => window.fixture.app.history.navigate('/slowreadybad'));
  await supersededGate.started;
  await expect(page.locator('h1')).toHaveText('slowreadybad');
  await page.locator('link[rel="stylesheet"][href="/style/a-late.css"]').evaluate(node => {
    const link = node as HTMLLinkElement;
    link.media = 'print';
    link.href = '/style/a-superlate.css';
  });
  await lateGates.get('a-superlate')!.started;
  const committedGate = makeGate();
  gates.push(committedGate);
  await page.evaluate(() => window.fixture.app.history.navigate('/slowready'));
  await committedGate.started;
  await expect(page.locator('h1')).toHaveText('slowready');
  lateGates.get('a-superlate')!.release();
  await expect.poll(() => page.locator('link[rel="stylesheet"][href="/style/a-superlate.css"]').evaluate(node => {
    const link = node as HTMLLinkElement;
    return !!link.sheet && link.sheet.disabled && link.sheet.media.mediaText === 'not all';
  })).toBe(true);
  await expect(page.locator('h1')).toHaveCSS('color', 'rgb(0, 128, 0)');
  supersededGate.release();
  committedGate.release();
  await settle(page, 'slowready');
  await expect(page.locator('h1')).toHaveCSS('color', 'rgb(0, 128, 0)');
});

test('a replacement sheet loaded just before cutover parks and rolls back through CSSOM', async ({ page }) => {
  let releaseCandidateCss!: () => void;
  let candidateCssRequested!: () => void;
  const candidateCssGate = new Promise<void>(resolve => { releaseCandidateCss = resolve; });
  const candidateCssStarted = new Promise<void>(resolve => { candidateCssRequested = resolve; });
  let releaseReady!: () => void;
  let readyRequested!: () => void;
  const readyGate = new Promise<void>(resolve => { releaseReady = resolve; });
  const readyStarted = new Promise<void>(resolve => { readyRequested = resolve; });
  let replacementRequests = 0;
  await page.route('**/style/a-before-suspend.css', route => {
    replacementRequests++;
    return route.fulfill({ contentType: 'text/css', headers: { 'cache-control': 'no-store' }, body: 'h1 { color: rgb(161, 0, 0); }' });
  });
  await page.route('**/style/slowreadybad.css', async route => {
    candidateCssRequested();
    await candidateCssGate;
    return route.fulfill({ contentType: 'text/css', body: 'h1 { color: rgb(0, 128, 0); }' });
  });
  await page.route('**/ready-gate', async route => {
    readyRequested();
    await readyGate;
    return route.fulfill({ body: 'released' });
  });
  await page.goto('/a');
  await settle(page, 'a');
  await page.evaluate(() => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="stylesheet"][href="/style/a.css"]')!;
    link.media = 'screen';
    link.href = '/style/a-before-suspend.css';
    window.fixture.app.history.navigate('/slowreadybad');
  });
  await candidateCssStarted;
  const replacement = page.locator('link[rel="stylesheet"][href="/style/a-before-suspend.css"]');
  await expect.poll(() => replacement.evaluate(node => !!(node as HTMLLinkElement).sheet)).toBe(true);
  await replacement.evaluate(node => {
    const link = node as HTMLLinkElement;
    Object.assign(window, { preSuspendSheet: { node: link, sheet: link.sheet } });
  });
  releaseCandidateCss();
  await readyStarted;
  await expect(page.locator('h1')).toHaveText('slowreadybad');
  await expect.poll(() => replacement.evaluate(node => {
    const link = node as HTMLLinkElement;
    return !!link.sheet && link.sheet.disabled && link.sheet.media.mediaText === 'not all';
  })).toBe(true);
  await expect(page.locator('h1')).toHaveCSS('color', 'rgb(0, 128, 0)');
  releaseReady();
  await expect(page.locator('h1')).toHaveText('a');
  await expect(page.locator('h1')).toHaveCSS('color', 'rgb(161, 0, 0)');
  const restored = await replacement.evaluate(node => {
    const link = node as HTMLLinkElement;
    const prior = (window as unknown as { preSuspendSheet: { node: HTMLLinkElement; sheet: CSSStyleSheet } }).preSuspendSheet;
    return {
      sameNode: link === prior.node,
      sameSheet: link.sheet === prior.sheet,
      media: link.sheet?.media.mediaText,
      disabled: link.sheet?.disabled,
    };
  });
  expect(restored).toEqual({ sameNode: true, sameSheet: true, media: 'screen', disabled: false });
  expect(replacementRequests).toBe(1);
});

test('failed SSR hydration restores the connected root stylesheet without moving it', async ({ page }) => {
  let releaseClient!: () => void;
  let clientRequested!: () => void;
  const clientGate = new Promise<void>(resolve => { releaseClient = resolve; });
  const clientStarted = new Promise<void>(resolve => { clientRequested = resolve; });
  let stylesheetRequests = 0;
  await page.route('**/client.js', async route => {
    clientRequested();
    await clientGate;
    return route.continue();
  });
  await page.route('**/style/badready.css', route => {
    stylesheetRequests++;
    return route.fulfill({ contentType: 'text/css', headers: { 'cache-control': 'no-store' }, body: 'h1 { color: rgb(4, 5, 6); }' });
  });
  const pageError = page.waitForEvent('pageerror');
  await page.goto('/badready', { waitUntil: 'commit' });
  await clientStarted;
  await expect.poll(() => page.locator('link[rel="stylesheet"][href="/style/badready.css"]').evaluate(node => !!(node as HTMLLinkElement).sheet)).toBe(true);
  const before = await page.locator('link[rel="stylesheet"][href="/style/badready.css"]').evaluate(node => {
    const link = node as HTMLLinkElement & Record<PropertyKey, unknown>;
    const key = Symbol.for('yvee.ssrRootStyle');
    link[key] = 23;
    (link.sheet as unknown as Record<PropertyKey, unknown>)[key] = 29;
    return { node: link[key], sheet: (link.sheet as unknown as Record<PropertyKey, unknown>)[key] };
  });
  const requestsBeforeClient = stylesheetRequests;
  releaseClient();
  await pageError;
  const after = await page.locator('link[rel="stylesheet"][href="/style/badready.css"]').evaluate(node => {
    const link = node as HTMLLinkElement & Record<PropertyKey, unknown>;
    return {
      node: link[Symbol.for('yvee.ssrRootStyle')],
      sheet: (link.sheet as unknown as Record<PropertyKey, unknown> | null)?.[Symbol.for('yvee.ssrRootStyle')],
      connected: link.isConnected,
      disabled: link.sheet?.disabled,
      media: link.sheet?.media.mediaText,
    };
  });
  expect(after).toEqual({ node: before.node, sheet: before.sheet, connected: true, disabled: false, media: '' });
  // The client stages one same-URL candidate stylesheet; restoration must not
  // cause a third no-store request by moving the still-connected SSR link.
  expect(stylesheetRequests - requestsBeforeClient).toBeLessThanOrEqual(1);
});
