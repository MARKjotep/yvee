import { createApp, hostile } from './app';
import { renderJSONScript } from '../../src/yvee';

const build = await Bun.build({ entrypoints: [`${import.meta.dir}/client.tsx`], target: 'browser', format: 'esm' });
if (!build.success) throw new AggregateError(build.logs, 'Browser fixture build failed');
const client = await build.outputs[0]!.text();
const interactionBuild = await Bun.build({
  entrypoints: [`${import.meta.dir}/interaction/client.ts`],
  target: 'browser', format: 'iife', write: false,
} as Bun.BuildConfig & { write: false });
if (!interactionBuild.success) throw new AggregateError(interactionBuild.logs, 'Yvee interaction fixture build failed');
const interactionOutput = interactionBuild.outputs.find(output => output.type.startsWith('text/javascript'));
if (!interactionOutput) throw new Error('Yvee interaction fixture produced no JavaScript output');
const interactionClient = await interactionOutput.text();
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
const render = createApp('fixture', true, '/client.js').server();
Bun.serve({ hostname: '127.0.0.1', port: Number(process.env.YVEE_FIXTURE_PORT ?? 3851), async fetch(request) {
  const url = new URL(request.url);
  if (url.pathname === '/health') return new Response('ok');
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
  if (url.pathname.startsWith('/style/')) return new Response('body { margin: 8px }', { headers: { 'content-type': 'text/css' } });
  const nonce = url.searchParams.has('csp') ? crypto.randomUUID() : undefined;
  const html = await render({ url, ...(nonce ? { nonce } : {}) });
  return new Response(html.replace('</head>', `${renderJSONScript({ text: hostile }, { id: 'bootstrap', ...(nonce ? { nonce } : {}) })}</head>`), { headers: { 'content-type': 'text/html', ...(nonce ? { 'content-security-policy': `default-src 'self'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; style-src-elem 'self' 'nonce-${nonce}'` } : {}) } });
} });
