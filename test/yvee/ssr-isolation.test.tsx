import { describe, it, expect } from 'bun:test';
import { Yvee, Page, State, Stateful, Scope, StateHook } from '../../src';
import { dom } from '../../src/dom/render/node.dom';
import { Wizard } from '../../src/dom/render/oz.dom';
import { snapshotData } from '../../src/yvee/rendering/request';
import { loadPage } from '../../src/yvee/client/load-page';
import { RouteBook } from '../../src/yvee/routing/routes';
import { toURL } from '../../src/yvee/routing/path';
import { finishHydrationPass, startHydrationPass } from '../../src/yvee/pages/page';

function barrier(count: number) {
  let release!: () => void;
  const waiting = new Promise<void>(resolve => { release = resolve; });
  return async () => { if (--count === 0) release(); await waiting; };
}

describe('SSR request isolation', () => {
  it('isolates overlapping fetch/body/head work, redirects, errors and stable IDs', async () => {
    const fetchGate = barrier(3), bodyGate = barrier(3), headGate = barrier(3);
    type Data = { user: { name: string } };
    class UserPage extends Page<Data> {
      count = State(0);
      override async fetch() { await fetchGate(); return {}; }
      override async body() {
        await bodyGate();
        if (this.params.name === 'broken') throw new Error('broken');
        return <p on={{ click() {} }}>{this.data.user.name}{this.count}</p>;
      }
      override async head() { await headGate(); return { title: this.data.user.name }; }
    }
    class ErrorPage extends Page<Data> {
      override async body() { await headGate(); return <p>{this.data.user.name} failed</p>; }
    }
    const app = new Yvee<Data>({ id: 'stable-root' });
    app.route('/:name')(UserPage); app.error(500, ErrorPage);
    app.use(({ url }) => url.path === '/redirect' ? { kind: 'redirect', to: '/good' } : undefined);
    const render = app.server();
    const original = { user: { name: 'alice' } };
    const jobs = [render({ url: '/redirect', data: original }), render({ url: '/good', data: { user: { name: 'bob' } } }), render({ url: '/broken', data: { user: { name: 'carol' } } })];
    original.user.name = 'changed-after-start';
    const [alice, bob, carol] = await Promise.all(jobs);
    expect(alice).toContain('alice'); expect(alice).not.toContain('bob'); expect(alice).not.toContain('carol');
    expect(bob).toContain('bob'); expect(bob).not.toContain('alice');
    expect(carol).toContain('carol failed'); expect(carol).not.toContain('alice');
    expect(alice!.match(/id="stable-root[^\"]*"/g)).toEqual(bob!.match(/id="stable-root[^\"]*"/g));
    expect(Wizard.keys).toEqual([]);
    expect(Object.keys(app.data)).toHaveLength(0);
  });

  it('copies and freezes nested plain data without mutating callers and rejects services', () => {
    const original = { user: { name: 'alice' }, array: new Array(3) };
    const copy = snapshotData(original);
    expect(copy).not.toBe(original); expect(copy.user).not.toBe(original.user);
    expect(Object.isFrozen(copy.user)).toBe(true);
    expect(Object.isFrozen(original.user)).toBe(false);
    expect(copy.array.length).toBe(3);
    expect(() => { copy.user.name = 'bob'; }).toThrow();
    expect(() => snapshotData({ date: new Date() })).toThrow('dataFactory');
  });

  it('owns factory services/scopes and disposes hooks on success, render failure and abort', async () => {
    const source = new Stateful('safe');
    let active = 0, notifications = 0;
    const orders: number[][] = [];
    class UserPage extends Page<{ scope: ReturnType<typeof Scope.create<{ user: { name: string } }>> }> {
      override body() { return <p>{this.data.scope.use('user').name}</p>; }
    }
    class BrokenPage extends Page { override body(): never { throw new Error('render failed'); } }
    const app = new Yvee(); app.route('/')(UserPage); app.route('/broken')(BrokenPage); app.error(500, BrokenPage);
    const render = app.server({ dataFactory: async ({ data, signal, onDispose }) => {
      active++;
      const order: number[] = []; orders.push(order);
      onDispose(() => { active--; order.push(1); });
      const stop = await StateHook<[string]>(() => { notifications++; }, [source], { id: crypto.randomUUID() });
      const listener = () => { notifications++; };
      source.addEventListener('updated', listener);
      onDispose(() => { stop(); source.removeEventListener('updated', listener); order.push(2); });
      signal!.throwIfAborted();
      return { scope: Scope.create({ user: { name: String(data?.name) } }) };
    } });
    const html = await Promise.all(['alice', 'bob'].map(name => render({ url: '/', data: { name } })));
    expect(html[0]).toContain('alice'); expect(html[0]).not.toContain('bob');
    expect(html[1]).toContain('bob');
    await expect(render({ url: '/broken' })).rejects.toThrow();
    expect(active).toBe(0); expect(orders).toEqual([[2, 1], [2, 1], [2, 1]]);
    source.value = 'after';
    expect(notifications).toBe(0);
    expect((source as unknown as { hooks: Map<string, unknown> }).hooks.size).toBe(0);
    const controller = new AbortController(); controller.abort();
    await expect(render({ url: '/', signal: controller.signal })).rejects.toThrow();
    expect(active).toBe(0);
    expect(() => Scope.use('user')).toThrow('not registered');
  });

  it('cleans up a partially failed/aborted factory and aggregates cleanup errors', async () => {
    const controller = new AbortController();
    let clean = 0;
    const render = new Yvee().server({ dataFactory: ({ onDispose }) => {
      onDispose(() => { clean++; });
      onDispose(() => { throw new Error('cleanup failed'); });
      controller.abort(new Error('aborted during factory'));
      return {};
    } });
    try { await render({ url: '/', signal: controller.signal }); throw new Error('expected failure'); }
    catch (error) {
      expect(error).toBeInstanceOf(AggregateError);
      expect((error as AggregateError).errors.map((e: Error) => e.message)).toEqual(['aborted during factory', 'cleanup failed']);
    }
    expect(clean).toBe(1);
  });
});

it('keeps overlapping roots on their own hydration pass when an error page is constructed later', async () => {
  const previousDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {} });

  let releaseA!: () => void;
  let releaseB!: () => void;
  let enteredA!: () => void;
  let enteredB!: () => void;
  const gateA = new Promise<void>(resolve => { releaseA = resolve; });
  const gateB = new Promise<void>(resolve => { releaseB = resolve; });
  const atA = new Promise<void>(resolve => { enteredA = resolve; });
  const atB = new Promise<void>(resolve => { enteredB = resolve; });
  let errorData: Record<string, unknown> | undefined;
  let errorAgain: Record<string, unknown> | undefined;
  let rootBData: Record<string, unknown> | undefined;
  let rootBAgain: Record<string, unknown> | undefined;
  const appA = {};
  const appB = {};
  const passA = startHydrationPass(appA);
  let passB: ReturnType<typeof startHydrationPass> | undefined;

  class BrokenPage extends Page<{ owner: string }> {
    override async body() { enteredA(); await gateA; throw new Error('page body failed'); }
  }
  class ErrorView extends Page<{ owner: string }> {
    override body() { errorData = this.ssrData(); errorAgain = this.ssrData(); return 'error'; }
  }
  class WaitingPage extends Page<{ owner: string }> {
    override async body() { enteredB(); await gateB; rootBData = this.ssrData(); rootBAgain = this.ssrData(); return 'root B'; }
  }

  const routesA = new RouteBook(); routesA.add('/', BrokenPage);
  const routesB = new RouteBook(); routesB.add('/', WaitingPage);
  const start = (app: object, routes: RouteBook, data: { owner: string }, errors = new Map()) =>
    loadPage({ app, routes, globalGuards: [], errors, url: toURL('/'), data, signal: new AbortController().signal });
  let resultA: Awaited<ReturnType<typeof start>> | undefined;
  let resultB: Awaited<ReturnType<typeof start>> | undefined;
  const jobA = start(appA, routesA, { owner: 'A' }, new Map([[500, ErrorView]])).then(value => { resultA = value; });
  let jobB: Promise<void> | undefined;

  try {
    await atA;
    passB = startHydrationPass(appB);
    jobB = start(appB, routesB, { owner: 'B' }).then(value => { resultB = value; });
    await atB;

    releaseA();
    await jobA;
    finishHydrationPass(passA);
    releaseB();
    await jobB;

    expect(errorData).toEqual({ owner: 'A' });
    expect(errorAgain).toBeUndefined();
    expect(rootBData).toEqual({ owner: 'B' });
    expect(rootBAgain).toBeUndefined();
  } finally {
    releaseA();
    releaseB();
    await Promise.allSettled([jobA, ...(jobB ? [jobB] : [])]);
    if (resultA?.kind === 'ready') resultA.dispose?.();
    if (resultB?.kind === 'ready') resultB.dispose?.();
    finishHydrationPass(passA);
    if (passB) finishHydrationPass(passB);
    if (previousDocument) Object.defineProperty(globalThis, 'document', previousDocument);
    else Reflect.deleteProperty(globalThis, 'document');
  }
});

it('keeps stateful body IDs per seed and SSR head IDs stable without retaining browser bindings', async () => {
  class ReactivePage extends Page {
    label = State('same');
    override body() { return <p>{this.label}</p>; }
    override async head() { return { elements: [await dom('meta', { name: 'description', content: this.label })] }; }
  }
  const app = new Yvee({ id: 'request-root' }); app.route('/')(ReactivePage);
  const render = app.server();
  const html = await Promise.all(Array.from({ length: 10 }, () => render({ url: '/' })));
  expect(new Set(html).size).toBe(1);
  // SSR head nodes use the stable `root:h` seed when they render, while the
  // document/body root uses the per-render app or server id.
  expect(html[0]).toContain('id="root:h-0"');
  expect(html[0]).toContain('<body id="request-root">');
  const other = await app.server({ id: 'other-root' })({ url: '/' });
  expect(other).toContain('id="root:h-0"');
  expect(other).toContain('<body id="other-root">');
  expect(other).not.toContain('id="request-root');
  expect(Wizard.keys).toEqual([]);
});

it('releases every request subscription across overlapping successful and failed renders', async () => {
  const gate = barrier(12);
  const source = new EventTarget();
  let live = 0, notifications = 0;
  class ResultPage extends Page {
    override async body() {
      await gate();
      if (this.params.result === 'fail') throw new Error('deliberate render failure');
      return <p>{String(this.data.user)}</p>;
    }
  }
  class BrokenErrorPage extends Page { override body(): never { throw new Error('error view failed'); } }
  const app = new Yvee(); app.route('/:result')(ResultPage); app.error(500, BrokenErrorPage);
  const render = app.server({ dataFactory: ({ data, onDispose }) => {
    live++;
    const callback = () => { notifications++; };
    source.addEventListener('ping', callback);
    onDispose(() => { live--; source.removeEventListener('ping', callback); });
    return { user: data?.user };
  } });
  const results = await Promise.allSettled(Array.from({ length: 12 }, (_, i) =>
    render({ url: i % 2 ? '/fail' : '/ok', data: { user: `user-${i}` } })));
  expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(6);
  expect(results.filter(result => result.status === 'rejected')).toHaveLength(6);
  results.forEach((result, i) => { if (result.status === 'fulfilled') expect(result.value).toContain(`user-${i}`); });
  expect(live).toBe(0);
  source.dispatchEvent(new Event('ping'));
  expect(notifications).toBe(0);
});

it('falls back to request data when a factory payload is not JSON serializable', async () => {
  const render = new Yvee().server({
    dataFactory: () => ({ service: () => 'server-only' }),
  });
  const html = await render({ url: '/', data: { name: 'alice' } });
  const json = /<script type="application\/json" id="ssr"[^>]*>([\s\S]*?)<\/script>/.exec(html)?.[1];
  expect(JSON.parse(json ?? 'null')).toEqual({ name: 'alice' });
  expect(html).not.toContain('server-only');
});

it('omits bootstrap data when the factory payload and request input both fail serialization', async () => {
  const app = new Yvee({ id: 'omit-root' }); app.route('/')(Page);
  const render = app.server({
    dataFactory: () => ({ service: () => 'server-only' }),
  });
  const html = await render({ url: '/', data: { request: () => 'request-only' } });
  expect(html).toStartWith('<!doctype html>');
  expect(html).toContain('<body id="omit-root">');
  expect(html).not.toContain('<script type="application/json"');
  expect(html).not.toContain('id="ssr"');
  expect(html).not.toContain('server-only');
  expect(html).not.toContain('request-only');
});

it('propagates non-TypeError bootstrap serialization failures instead of falling back', async () => {
  const render = new Yvee().server({
    dataFactory: () => ({ value: { toJSON() { throw new Error('boom'); } } }),
  });
  await expect(render({ url: '/', data: { fallback: true } })).rejects.toThrow('boom');
});
