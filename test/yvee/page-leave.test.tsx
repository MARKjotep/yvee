import { expect, it } from 'bun:test';
import { State } from '../../src/core/core.core';
import { YveeClient } from '../../src/yvee/client/runtime/client';
import { Page } from '../../src/yvee/pages/page';
import { toURL } from '../../src/yvee/routing/path';

it('detaches hook URL and params snapshots and skips destination loading on denial', async () => {
  let loads = 0;
  class Draft extends Page<{ text: string }> {
    override pageWillLeave(context: import('../../src/yvee/pages/page').PageLeaveContext<{ text: string }>) {
      context.from.params.set('changed', 'yes');
      context.to.params.set('changed', 'yes');
      (context.params as Record<string, string>).id = 'changed';
      return { kind: 'stop' as const };
    }
  }
  const page = new Draft(); page.params = { id: 'original' }; page.data = { text: 'draft' };
  const initial = toURL('/a?x=1');
  const url = State(initial);
  const client = new YveeClient({ id: 'leave-test', base: '/', useHistory: false, url, root: State([]), onLoading() {}, onUnmount() {}, load: async () => { loads++; throw new Error('unexpected load'); }, getHead: () => ({}), getLayout: () => undefined } as never);
  const runtime = client as unknown as { mounted: boolean; currentURL: typeof initial; activePage: Page };
  runtime.mounted = true; runtime.currentURL = initial; runtime.activePage = page;
  client.navigate('/b?y=2');
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(loads).toBe(0);
  expect(initial.params.toString()).toBe('x=1');
  expect(page.params.id).toBe('original');
  expect(url.value).toBe(initial);
});
