import { describe, expect, it } from 'bun:test';
import { Page, Yvee } from '../../src';

function deferred<T = void>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}

function bootstrapData(html: string) {
  const json = /<script type="application\/json" id="ssr"[^>]*>([\s\S]*?)<\/script>/.exec(html)?.[1];
  return JSON.parse(json ?? 'null');
}

describe('adversarial SSR request context', () => {
  it('keeps overlapping factory services private and request-local through reverse completion', async () => {
    const entered = [deferred(), deferred()];
    const gates = [deferred(), deferred()];
    const disposed = new Map<string, number>();

    class ServicePage extends Page {
      override async body() {
        const service = this.data.service as () => string;
        const wait = this.data.wait as () => Promise<void>;
        const publicLabel = String(this.data.publicLabel);
        entered[publicLabel === 'alpha' ? 0 : 1].resolve();
        await wait();
        return <p>{service()}</p>;
      }
    }

    const app = new Yvee();
    app.route('/')(ServicePage);
    const render = app.server({
      dataFactory: ({ data, onDispose }) => {
        const publicLabel = String(data?.publicLabel);
        const index = publicLabel === 'alpha' ? 0 : 1;
        // The token exists only inside this request's closure. The service and
        // promise deliberately make this factory payload unserializable.
        const privateToken = `service-private-token-${publicLabel}-7c91`;
        onDispose(() => disposed.set(publicLabel, (disposed.get(publicLabel) ?? 0) + 1));
        return {
          publicLabel,
          service: () => privateToken.endsWith(publicLabel === 'alpha' ? 'alpha-7c91' : 'beta-7c91')
            ? `service:${publicLabel}`
            : 'wrong-service',
          wait: () => gates[index].promise,
        };
      },
    });

    const alphaJob = render({ url: '/', data: { publicLabel: 'alpha' } });
    const betaJob = render({ url: '/', data: { publicLabel: 'beta' } });
    await Promise.all(entered.map(signal => signal.promise));

    gates[1].resolve();
    const betaHTML = await betaJob;
    gates[0].resolve();
    const alphaHTML = await alphaJob;

    expect(betaHTML).toContain('<p>service:beta</p>');
    expect(alphaHTML).toContain('<p>service:alpha</p>');
    expect(bootstrapData(alphaHTML)).toEqual({ publicLabel: 'alpha' });
    expect(bootstrapData(betaHTML)).toEqual({ publicLabel: 'beta' });
    for (const html of [alphaHTML, betaHTML]) {
      expect(html).not.toContain('service-private-token-');
      expect(html).not.toContain('wrong-service');
    }
    expect(disposed).toEqual(new Map([['alpha', 1], ['beta', 1]]));
  });

  it('rejects accessor-bearing request data without invoking its getter', async () => {
    let getterCalls = 0;
    const data = {} as Record<string, unknown>;
    Object.defineProperty(data, 'private', {
      enumerable: true,
      get() {
        getterCalls++;
        return 'must-not-be-read';
      },
    });

    await expect(new Yvee().server()({ url: '/', data })).rejects.toThrow('SSR data must not contain accessors.');
    expect(getterCalls).toBe(0);
  });
});
