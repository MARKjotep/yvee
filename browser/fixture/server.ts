import { createApp, hostile } from './app';
import { renderJSONScript } from '../../src/yvee';

const build = await Bun.build({ entrypoints: [`${import.meta.dir}/client.tsx`], target: 'browser', format: 'esm' });
if (!build.success) throw new AggregateError(build.logs, 'Browser fixture build failed');
const client = await build.outputs[0]!.text();
const sessionBuild = await Bun.build({ entrypoints: [`${import.meta.dir}/session-reconciliation/client.ts`], target: 'browser', format: 'esm' });
if (!sessionBuild.success) throw new AggregateError(sessionBuild.logs, 'Session fixture build failed');
const sessionClient = await sessionBuild.outputs[0]!.text();
const csrfBuild = await Bun.build({ entrypoints: [`${import.meta.dir}/csrf.ts`], target: 'browser', format: 'esm' });
if (!csrfBuild.success) throw new AggregateError(csrfBuild.logs, 'CSRF fixture build failed');
const csrfClient = await csrfBuild.outputs[0]!.text();
const interactionBuild = await Bun.build({
  entrypoints: [`${import.meta.dir}/interaction/client.ts`],
  target: 'browser', format: 'iife', write: false,
} as Bun.BuildConfig & { write: false });
if (!interactionBuild.success) throw new AggregateError(interactionBuild.logs, 'Yvee interaction fixture build failed');
const interactionOutput = interactionBuild.outputs.find(output => output.type.startsWith('text/javascript'));
if (!interactionOutput) throw new Error('Yvee interaction fixture produced no JavaScript output');
const interactionClient = await interactionOutput.text();
const regionPreloadBuild = await Bun.build({
  entrypoints: [`${import.meta.dir}/region-preload-client.ts`],
  target: 'browser', format: 'esm', write: false,
} as Bun.BuildConfig & { write: false });
if (!regionPreloadBuild.success) throw new AggregateError(regionPreloadBuild.logs, 'Region preload fixture build failed');
const regionPreloadClient = await regionPreloadBuild.outputs[0]!.text();
const assetBuild = await Bun.build({
  entrypoints: [`${import.meta.dir}/assets/route-a.ts`, `${import.meta.dir}/assets/route-b.ts`],
  target: 'browser', format: 'esm', splitting: true, sourcemap: 'external', write: false,
} as Bun.BuildConfig & { write: false });
if (!assetBuild.success) throw new AggregateError(assetBuild.logs, 'Browser asset fixture build failed');
const generatedAssets = new Map(assetBuild.outputs
  .filter(output => !output.path.endsWith('.map'))
  .map(output => [output.path.replace(/^\.\//, ''), output]));
const generatedManifest = {
  routeA: { js: 'route-a.js', css: 'route-a.css' },
  routeB: { js: 'route-b.js', css: 'route-b.css' },
};
const fixtureSvg = await Bun.file(`${import.meta.dir}/assets/media/fixture.svg`).arrayBuffer();
const accountDashboardWorker = await Bun.file(`${import.meta.dir}/account-dashboard-offline-sw.js`).text();
const hydrationEffectHits = new Map<string, number>();
const fixtureSessions = new Map<string, { identity: string | null; revision: number }>();
const render = createApp('fixture', true, '/client.js').server();
const staticPortalRender = createApp(undefined, true, '/portal/client.js', '/portal').server();
Bun.serve({ hostname: '127.0.0.1', port: Number(process.env.YVEE_FIXTURE_PORT ?? 3851), async fetch(request) {
  const url = new URL(request.url);
  if (url.pathname === '/session-reconciliation/change' && request.method === 'POST') {
    const key = url.searchParams.get('scenario') ?? 'default';
    const current = fixtureSessions.get(key) ?? { identity: 'alice', revision: 0 };
    fixtureSessions.set(key, { identity: url.searchParams.get('identity') || null, revision: current.revision + 1 });
    return Response.json(fixtureSessions.get(key));
  }
  if (url.pathname === '/session-reconciliation/check') {
    const scenario = url.searchParams.get('scenario');
    if (scenario) {
      const session = fixtureSessions.get(scenario) ?? { identity: 'alice', revision: 0 };
      return Response.json(session.identity === url.searchParams.get('identity') ? 'valid' : 'invalid', { headers: { 'cache-control': 'no-store' } });
    }
    const outcome = url.searchParams.get('outcome');
    return Response.json(outcome === 'invalid' || outcome === 'unavailable' ? outcome : 'valid', { headers: { 'cache-control': 'no-store' } });
  }
  if (url.pathname === '/session-reconciliation/client.js') return new Response(sessionClient, { headers: { 'content-type': 'text/javascript' } });
  if (url.pathname === '/session-reconciliation') return new Response('<!doctype html><title>Session fixture</title><script type="module" src="/session-reconciliation/client.js"></script>', { headers: { 'content-type': 'text/html' } });
  if (url.pathname === '/health') return new Response('ok');
  if (url.pathname === '/account-dashboard/sw.js') {
    return new Response(accountDashboardWorker, { headers: { 'content-type': 'text/javascript', 'service-worker-allowed': '/account-dashboard/' } });
  }
  if (url.pathname === '/account-dashboard/' || url.pathname === '/account-dashboard/settings') {
    return new Response('<!doctype html><html><head><meta charset="utf-8"><title>Account dashboard</title><link rel="stylesheet" href="/account-dashboard/assets/dashboard.7ac31f2b.css"></head><body><main><h1>Account dashboard</h1><p id="shell-proof">Public dashboard shell</p><script src="/account-dashboard/assets/dashboard.7ac31f2b.js"></script><script>navigator.serviceWorker.register("/account-dashboard/sw.js", { scope: "/account-dashboard/" });</script></main></body></html>', { headers: { 'content-type': 'text/html' } });
  }
  if (url.pathname === '/account-dashboard/assets/dashboard.7ac31f2b.js') {
    return new Response('globalThis.accountDashboardAsset = "public-dashboard-asset-v1";', { headers: { 'content-type': 'text/javascript' } });
  }
  if (url.pathname === '/account-dashboard/assets/dashboard.7ac31f2b.css') {
    return new Response('#shell-proof { color: rgb(12, 34, 56); }', { headers: { 'content-type': 'text/css' } });
  }
  if (url.pathname === '/account-dashboard/api/profile') {
    return Response.json({ account: 'private-user', email: 'private@example.test' }, { headers: { 'cache-control': 'no-store' } });
  }
  if (url.pathname === '/__yvee_fixture__/fixture.svg') {
    return new Response(fixtureSvg, { headers: { 'content-type': 'image/svg+xml' } });
  }
  if (url.pathname === '/csrf-origins/client.js') return new Response(csrfClient, { headers: { 'content-type': 'text/javascript' } });
  if (url.pathname === '/csrf-origins') return new Response('<!doctype html><html><head><meta charset="utf-8"><title>CSRF origins</title></head><body><script type="module" src="/csrf-origins/client.js"></script></body></html>', { headers: { 'content-type': 'text/html' } });
  if (url.pathname === '/csrf-ok') return Response.json({ ok: true });
  if (url.pathname === '/csrf-redirect') return Response.redirect('https://evil.test/collect', 307);
  if (url.pathname === '/csrf-mint-redirect') return Response.redirect('https://evil.test/mint', 302);
  if (url.pathname === '/region-preload/client.js') return new Response(regionPreloadClient, { headers: { 'content-type': 'text/javascript' } });
  if (url.pathname === '/region-preload.css') return new Response('#preload-proof { color: rgb(1, 2, 3); }', { headers: { 'content-type': 'text/css' } });
  if (url.pathname === '/region-preload') {
    return new Response('<!doctype html><html><head><meta charset="utf-8"><title>Region preload fixture</title></head><body><p id="preload-proof">Stylesheet preload proof</p><script type="module" src="/region-preload/client.js"></script></body></html>', { headers: { 'content-type': 'text/html' } });
  }
  if (url.pathname === '/portal/client.js') return new Response(client, { headers: { 'content-type': 'text/javascript' } });
  if (url.pathname.startsWith('/portal/style/')) return new Response('body { margin: 8px }', { headers: { 'content-type': 'text/css' } });
  if (url.pathname === '/portal' || url.pathname.startsWith('/portal/')) {
    // Model a static host's index fallback: every non-asset URL under /portal
    // receives the same shell while the browser keeps its requested deep URL.
    const result = await staticPortalRender.withStatus({ url: new URL('/portal/', url.origin) });
    const html = result.html.replace('</head>', `${renderJSONScript({ text: hostile }, { id: 'bootstrap' })}</head>`);
    return new Response(html, { status: result.status, headers: { 'content-type': 'text/html' } });
  }
  if (url.pathname === '/hydration-effects-hit') {
    const key = url.searchParams.get('case') ?? 'default';
    hydrationEffectHits.set(key, (hydrationEffectHits.get(key) ?? 0) + 1);
    return new Response('counted');
  }
  if (url.pathname === '/hydration-effects-count') {
    const key = url.searchParams.get('case') ?? 'default';
    return Response.json({ count: hydrationEffectHits.get(key) ?? 0 });
  }
  if (url.pathname.endsWith('/generated/manifest.json')) {
    return Response.json(generatedManifest, { headers: { 'access-control-allow-origin': '*' } });
  }
  const generated = url.pathname.match(/\/generated\/([^/]+)$/)?.[1];
  if (generated) {
    const output = generatedAssets.get(generated);
    if (!output) return new Response('missing generated fixture asset', { status: 404 });
    return new Response(await output.arrayBuffer(), {
      headers: { 'content-type': output.type, 'access-control-allow-origin': '*' },
    });
  }
  if (url.pathname === '/client.js') return new Response(client, { headers: { 'content-type': 'text/javascript' } });
  if (url.pathname === '/interaction.js') return new Response(interactionClient, { headers: { 'content-type': 'text/javascript' } });
  if (url.pathname === '/gate') return new Response('released');
  if (url.pathname === '/region-bind-gate') return new Response('released');
  if (url.pathname.startsWith('/style/')) {
    const route = url.pathname.split('/').at(-1)?.replace('.css', '');
    if (route === 'matrix-empty') return new Response('', { headers: { 'content-type': 'text/css' } });
    if (route === 'matrix-conditional') return new Response('h1 { color: rgb(40, 80, 180); }', { headers: { 'content-type': 'text/css' } });
    if (route === 'regions') return new Response('main { color: rgb(60, 70, 150); }', { headers: { 'content-type': 'text/css', 'cache-control': 'no-store' } });
    if (route === 'region-left') return new Response('body > main > main { color: rgb(10, 30, 90); }', { headers: { 'content-type': 'text/css', 'cache-control': 'no-store' } });
    if (route === 'region-head-only') return new Response('body > main > main { color: rgb(90, 40, 130); }', { headers: { 'content-type': 'text/css', 'cache-control': 'no-store' } });
    if (route === 'region-right') return new Response('body > main > main { color: rgb(20, 120, 60); }', { headers: { 'content-type': 'text/css', 'cache-control': 'no-store' } });
    if (route === 'region-broken') return new Response('body > main > main { color: rgb(180, 90, 0); }', { headers: { 'content-type': 'text/css', 'cache-control': 'no-store' } });
    if (route === 'nested-b') return new Response('#secondary h1 { color: rgb(20, 120, 60); }', { headers: { 'content-type': 'text/css' } });
    if (route === 'nested-badready') return new Response('#secondary h1 { color: rgb(180, 90, 0); }', { headers: { 'content-type': 'text/css' } });
    const colors: Record<string, string> = { a: 'rgb(161, 0, 0)', b: 'rgb(0, 128, 0)', c: 'rgb(0, 0, 161)', slowready: 'rgb(0, 128, 0)', slowreadybad: 'rgb(0, 128, 0)' };
    return new Response(`body { margin: 8px } h1 { color: ${colors[route ?? ''] ?? 'rgb(0, 0, 0)'} }`, { headers: { 'content-type': 'text/css' } });
  }
  if (url.pathname === '/trusted-types') {
    const result = await render.withStatus({ url });
    const html = result.html.replace('</head>', `${renderJSONScript({ text: hostile }, { id: 'bootstrap' })}</head>`);
    return new Response(html, {
      status: result.status,
      headers: {
        'content-type': 'text/html',
        'content-security-policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; require-trusted-types-for 'script'",
      },
    });
  }
  const nonce = url.searchParams.has('csp') ? crypto.randomUUID() : undefined;
  const result = await render.withStatus({ url, ...(nonce ? { nonce } : {}) });
  const html = result.html.replace('</head>', `${renderJSONScript({ text: hostile }, { id: 'bootstrap', ...(nonce ? { nonce } : {}) })}</head>`);
  return new Response(html, { status: result.status, headers: { 'content-type': 'text/html', ...(nonce ? { 'content-security-policy': `default-src 'self'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; style-src-elem 'self' 'nonce-${nonce}'` } : {}) } });
} });
