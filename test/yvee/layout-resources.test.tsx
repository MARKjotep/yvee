import { describe, expect, it } from "bun:test";
import { Page, route, State, StateHook, Yvee } from "../../src";
import { dom } from "../../src/dom/render/node.dom";

@route("/")
class LayoutPage extends Page { override body() { return "page"; } }

function appWithPage() {
  const app = new Yvee({ history: false });
  app.register(LayoutPage);
  return app;
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

describe("layout resource ownership", () => {
  it("cleans up a real subscription after each of 150 renders", async () => {
    const app = appWithPage();
    const source = State(0);
    let active = 0, cleanups = 0, notifications = 0;
    app.Main(async (content, { resources }) => {
      const stop = await StateHook<[number]>(() => { notifications++; }, [source]);
      active++;
      resources.defer(() => { stop(); active--; cleanups++; });
      return <div>{content}</div>;
    });
    const render = app.render();
    for (let i = 0; i < 150; i++) {
      await render({ url: "/" });
      expect(active).toBe(0);
      expect(cleanups).toBe(i + 1);
    }
    source.value++;
    await source.flush();
    expect(notifications).toBe(0);
  });

  it("keeps overlapping requests independent in reverse completion order", async () => {
    const app = appWithPage();
    const gates = [deferred(), deferred()];
    const entered = [deferred(), deferred()];
    const disposed: number[] = [];
    let next = 0;
    app.Main(async (content, { resources }) => {
      const index = next++;
      resources.defer(() => disposed.push(index));
      entered[index]!.resolve();
      await gates[index]!.promise;
      return <div>{content}</div>;
    });
    const render = app.render();
    const first = render({ url: "/" });
    await entered[0]!.promise;
    const second = render({ url: "/" });
    await entered[1]!.promise;
    gates[1]!.resolve(); await second;
    expect(disposed).toEqual([1]);
    gates[0]!.resolve(); await first;
    expect(disposed).toEqual([1, 0]);
  });

  it("waits for an aborted pending layout and disposes late registration", async () => {
    const app = appWithPage(), gate = deferred(), entered = deferred();
    const controller = new AbortController();
    let cleanup = 0;
    app.Main(async (content, { resources }) => {
      entered.resolve(); await gate.promise;
      resources.defer(() => cleanup++);
      return <div>{content}</div>;
    });
    const pending = app.render()({ url: "/", signal: controller.signal });
    await entered.promise;
    controller.abort(new Error("aborted layout"));
    expect(cleanup).toBe(0);
    gate.resolve();
    await expect(pending).rejects.toThrow("aborted layout");
    expect(cleanup).toBe(1);
  });

  it("retains layout and factory cleanup failures with the primary error", async () => {
    const app = appWithPage();
    let factoryCleaned = false;
    app.Main((_content, { resources }) => {
      resources.defer(() => { throw new Error("layout cleanup"); });
      throw new Error("layout failure");
    });
    const render = app.server({ dataFactory: ({ onDispose }) => {
      onDispose(() => { factoryCleaned = true; }); return {};
    } });
    try { await render({ url: "/" }); throw new Error("expected failure"); }
    catch (error) {
      expect(error).toBeInstanceOf(AggregateError);
      const errors = (error as AggregateError).errors;
      expect(errors[0].message).toBe("layout failure");
      expect(errors[1].errors[0].message).toBe("layout cleanup");
    }
    expect(factoryCleaned).toBe(true);
  });
});

it('disposes a redirected page without affecting another request layout', async () => {
  const app = new Yvee({ history: false });
  const trace: string[] = [];
  const gate = deferred(), entered = deferred();
  class Redirected extends Page {
    constructor() { super(); this.resources.defer(() => trace.push('discarded page')); }
    override body() { return 'discarded'; }
  }
  class Selected extends Page {
    constructor() { super(); this.resources.defer(() => trace.push('selected page')); }
    override body() { return 'selected'; }
  }
  app.route('/redirect')(Redirected); app.route('/selected')(Selected);
  app.use(({ url }) => url.path === '/redirect' ? { kind: 'redirect', to: '/selected' } : undefined);
  let count = 0;
  app.Main(async (content, { resources }) => {
    const index = count++;
    resources.defer(() => trace.push(`layout ${index}`));
    if (index === 0) { entered.resolve(); await gate.promise; }
    return <div>{content}</div>;
  });
  const render = app.server();
  const first = render({ url: '/selected' });
  await entered.promise;
  await render({ url: '/redirect' });
  expect(trace).toEqual(['discarded page', 'layout 1', 'selected page']);
  gate.resolve(); await first;
  expect(trace).toEqual(['discarded page', 'layout 1', 'selected page', 'layout 0', 'selected page']);
});

it('disposes the layout before the page and factory after output serialization fails', async () => {
  const trace: string[] = [];
  const app = new Yvee({ history: false });
  class OwnedPage extends Page {
    constructor() { super(); this.resources.defer(() => trace.push('page')); }
    override body() { return 'long content'; }
  }
  app.route('/')(OwnedPage);
  app.Main((content, { resources }) => {
    resources.defer(() => trace.push('layout'));
    return <div>{content}</div>;
  });
  const render = app.server({ maxOutputBytes: 1, dataFactory: ({ onDispose }) => {
    onDispose(() => trace.push('factory')); return {};
  } });
  await expect(render({ url: '/' })).rejects.toThrow();
  expect(trace).toEqual(['layout', 'page', 'factory']);
});
