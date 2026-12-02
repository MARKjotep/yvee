import { createApp } from '../browser/fixture/app';

const warmup = 20;
const samples = 50;
const batchCount = 5;
const render = createApp().server();
const request = { url: 'http://127.0.0.1/runtime-measure' };

for (let i = 0; i < warmup; i++) await render(request);

const latencyMs: number[] = [];
for (let i = 0; i < samples; i++) {
  const start = performance.now();
  const html = await render(request);
  const elapsed = performance.now() - start;
  if (!html.includes('<h1>runtime-measure</h1>')) throw new Error('SSR fixture output did not contain the requested route.');
  latencyMs.push(Number(elapsed.toFixed(3)));
}

const throughput: Array<{ renders: number; elapsedMs: number; rendersPerSecond: number }> = [];
for (let batch = 0; batch < batchCount; batch++) {
  const renders = 50;
  const start = performance.now();
  for (let i = 0; i < renders; i++) await render(request);
  const elapsedMs = performance.now() - start;
  throughput.push({ renders, elapsedMs: Number(elapsedMs.toFixed(3)), rendersPerSecond: Number((renders * 1000 / elapsedMs).toFixed(2)) });
}

console.log(JSON.stringify({
  kind: 'yvee-ssr-measurements',
  runtime: `Bun ${Bun.version}`,
  platform: `${process.platform}/${process.arch}`,
  warmupRenders: warmup,
  latencySamples: latencyMs.length,
  latencyMs,
  throughputBatchCount: throughput.length,
  throughput,
  note: 'Sequential in-process fixture measurements; not an HTTP server benchmark or production workload.',
}));
