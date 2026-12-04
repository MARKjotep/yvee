const sanitizedHTMLBuild = await Bun.build({ entrypoints: [`${import.meta.dir}/fixture.ts`], target: 'browser', format: 'esm' });
if (!sanitizedHTMLBuild.success) throw new AggregateError(sanitizedHTMLBuild.logs, 'Sanitized HTML fixture build failed');
const sanitizedHTMLClient = await sanitizedHTMLBuild.outputs[0]!.text();

Bun.serve({
  hostname: '127.0.0.1',
  port: Number(process.env.QT_FIXTURE_PORT ?? 3861),
  fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/sanitized-html/client.js') return new Response(sanitizedHTMLClient, { headers: { 'content-type': 'text/javascript' } });
    if (url.pathname === '/sanitized-html') {
      return new Response('<!doctype html><html><head><meta charset="utf-8"><title>Sanitized HTML fixture</title></head><body><main id="fixture"><div id="host"></div></main><script type="module" src="/sanitized-html/client.js"></script></body></html>', { headers: { 'content-type': 'text/html' } });
    }
    return new Response('Not found', { status: 404 });
  },
});
