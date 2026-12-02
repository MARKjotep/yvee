import { describe, it, expect } from 'bun:test';
import { Yvee, Page } from '../../src';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

describe('SSR locale and timezone request context', () => {
  it('keeps locale, timezone, user data and route params isolated across reversed async renders', async () => {
    const entered = { first: deferred(), second: deferred() };
    const release = { first: deferred(), second: deferred() };
    const completed: string[] = [];
    const instant = new Date('2024-01-15T12:34:00.000Z');
    const options: Intl.DateTimeFormatOptions = {
      dateStyle: 'full',
      timeStyle: 'long',
    };

    type RequestData = {
      user: string;
      locale: string;
      timeZone: string;
      gate: 'first' | 'second';
    };

    class LocalePage extends Page<RequestData> {
      override async body() {
        const gate = this.data.gate;
        entered[gate].resolve();
        await release[gate].promise;
        const formatted = new Intl.DateTimeFormat(this.data.locale, {
          ...options,
          timeZone: this.data.timeZone,
        }).format(instant);
        completed.push(gate);
        return <p>{this.params.region}|{this.params.name}|{this.data.user}|{this.data.locale}|{this.data.timeZone}|{formatted}</p>;
      }
    }

    const app = new Yvee<RequestData>();
    app.route('/:region/:name')(LocalePage);
    const render = app.server();
    const firstData: RequestData = {
      gate: 'first', user: 'alice', locale: 'en-US', timeZone: 'America/Los_Angeles',
    };
    const secondData: RequestData = {
      gate: 'second', user: 'bob', locale: 'de-DE', timeZone: 'Europe/Berlin',
    };
    const firstJob = render({ url: '/north/alice-route', data: firstData });
    const secondJob = render({ url: '/south/bob-route', data: secondData });

    const firstExpected = new Intl.DateTimeFormat(firstData.locale, {
      ...options,
      timeZone: firstData.timeZone,
    }).format(instant);
    const secondExpected = new Intl.DateTimeFormat(secondData.locale, {
      ...options,
      timeZone: secondData.timeZone,
    }).format(instant);

    try {
      await Promise.all([entered.first.promise, entered.second.promise]);
      release.second.resolve();
      const secondHTML = await secondJob;
      release.first.resolve();
      const firstHTML = await firstJob;

      expect(completed).toEqual(['second', 'first']);
      for (const value of ['north', 'alice-route', 'alice', 'en-US', 'America/Los_Angeles', firstExpected]) {
        expect(firstHTML).toContain(value);
        expect(secondHTML).not.toContain(value);
      }
      for (const value of ['south', 'bob-route', 'bob', 'de-DE', 'Europe/Berlin', secondExpected]) {
        expect(secondHTML).toContain(value);
        expect(firstHTML).not.toContain(value);
      }
    } finally {
      release.first.resolve();
      release.second.resolve();
      await Promise.allSettled([firstJob, secondJob]);
    }
  });
});
