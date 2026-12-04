import { expect, test, type Page } from '@playwright/test';

type Item = { id: string; label: string };

type KeyedFixtureWindow = Window & {
  __keyedFixture: {
    keyedItems: { flush(): Promise<void> };
    setKeyedItems(items: Item[]): void;
  };
  __referenceList?: HTMLUListElement;
  __referenceRows?: Map<string, HTMLLIElement>;
  __referenceLocalCounts?: Map<string, number>;
  __yveeTrace?: string[];
  __referenceTrace?: string[];
};

async function openKeyed(page: Page) {
  await page.goto('/keyed');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
}

async function installReference(page: Page) {
  await page.evaluate(() => {
    const win = window as unknown as KeyedFixtureWindow;
    const yveeList = document.querySelector<HTMLUListElement>('#keyed-list')!;
    const reference = document.createElement('ul');
    reference.id = 'reference-keyed-list';
    yveeList.after(reference);

    const rows = new Map<string, HTMLLIElement>();
    const localCounts = new Map<string, number>();
    const makeRow = (item: Item, index: number) => {
      const row = document.createElement('li');
      row.setAttribute('data-item-id', item.id);

      const value = document.createElement('span');
      value.setAttribute('class', 'row-value');
      value.textContent = JSON.stringify(item);
      row.append(value);

      const rowIndex = document.createElement('span');
      rowIndex.setAttribute('class', 'row-index');
      rowIndex.textContent = String(index);
      row.append(rowIndex);

      const input = document.createElement('input');
      input.setAttribute('class', 'row-input');
      input.value = item.label;
      row.append(input);

      const video = document.createElement('video');
      video.setAttribute('class', 'row-video');
      video.setAttribute('muted', '');
      video.setAttribute('playsinline', '');
      row.append(video);

      const button = document.createElement('button');
      button.setAttribute('class', 'row-local');
      localCounts.set(item.id, 0);
      button.textContent = '0';
      button.addEventListener('click', () => {
        const count = (localCounts.get(item.id) ?? 0) + 1;
        localCounts.set(item.id, count);
        button.textContent = String(count);
      });
      row.append(button);
      return row;
    };

    const reconcile = (items: Item[]) => {
      const nextKeys = new Set(items.map(item => item.id));
      for (const [key, row] of rows) {
        if (!nextKeys.has(key)) {
          row.remove();
          rows.delete(key);
          localCounts.delete(key);
        }
      }

      items.forEach((item, index) => {
        let row = rows.get(item.id);
        if (!row) {
          row = makeRow(item, index);
          rows.set(item.id, row);
        }
        row.setAttribute('data-item-id', item.id);
        row.querySelector('.row-value')!.textContent = JSON.stringify(item);
        row.querySelector('.row-index')!.textContent = String(index);
        (row.querySelector('.row-input') as HTMLInputElement).value = item.label;
        const next = reference.children[index] ?? null;
        if (next !== row) reference.insertBefore(row, next);
      });
    };

    const traceOn = (list: HTMLUListElement, target: string, sink: string[]) => {
      list.addEventListener('click', event => {
        sink.push(`capture:${target}:${(event.target as Element).className}`);
      }, true);
      list.addEventListener('click', event => {
        sink.push(`bubble:${target}:${(event.target as Element).className}`);
      });
    };

    const yveeTrace: string[] = [];
    const referenceTrace: string[] = [];
    traceOn(yveeList, 'list', yveeTrace);
    reconcile([{ id: 'a', label: 'Alpha' }, { id: 'b', label: 'Beta' }, { id: 'c', label: 'Gamma' }]);
    traceOn(reference, 'list', referenceTrace);
    win.__referenceList = reference;
    win.__referenceRows = rows;
    win.__referenceLocalCounts = localCounts;
    win.__yveeTrace = yveeTrace;
    win.__referenceTrace = referenceTrace;
  });
}

async function applyItems(page: Page, items: Item[]) {
  await page.evaluate(async items => {
    const win = window as unknown as KeyedFixtureWindow;
    win.__keyedFixture.setKeyedItems(items);
    await win.__keyedFixture.keyedItems.flush();

    const list = win.__referenceList!;
    const rows = win.__referenceRows!;
    const counts = win.__referenceLocalCounts!;
    const nextKeys = new Set(items.map(item => item.id));
    for (const [key, row] of rows) {
      if (!nextKeys.has(key)) {
        row.remove();
        rows.delete(key);
        counts.delete(key);
      }
    }
    items.forEach((item, index) => {
      let row = rows.get(item.id);
      if (!row) {
        row = document.createElement('li');
        row.setAttribute('data-item-id', item.id);
        const value = document.createElement('span');
        value.setAttribute('class', 'row-value');
        row.append(value);
        const rowIndex = document.createElement('span');
        rowIndex.setAttribute('class', 'row-index');
        row.append(rowIndex);
        const input = document.createElement('input');
        input.setAttribute('class', 'row-input');
        input.value = item.label;
        row.append(input);
        const video = document.createElement('video');
        video.setAttribute('class', 'row-video');
        video.setAttribute('muted', '');
        video.setAttribute('playsinline', '');
        row.append(video);
        const button = document.createElement('button');
        button.setAttribute('class', 'row-local');
        counts.set(item.id, 0);
        button.textContent = '0';
        button.addEventListener('click', () => {
          const count = (counts.get(item.id) ?? 0) + 1;
          counts.set(item.id, count);
          button.textContent = String(count);
        });
        row.append(button);
        rows.set(item.id, row);
      }
      row.querySelector('.row-value')!.textContent = JSON.stringify(item);
      row.querySelector('.row-index')!.textContent = String(index);
      const next = list.children[index] ?? null;
      if (next !== row) list.insertBefore(row, next);
    });
  }, items);
}

async function normalizedLists(page: Page) {
  return page.evaluate(() => {
    const normalize = (list: Element) => Array.from(list.children, row => {
      const element = row as HTMLLIElement;
      return {
        id: element.getAttribute('data-item-id'),
        value: element.querySelector('.row-value')?.textContent,
        index: element.querySelector('.row-index')?.textContent,
        input: (element.querySelector('.row-input') as HTMLInputElement | null)?.value,
        videoAttributes: Array.from(element.querySelector('.row-video')?.attributes ?? [], attr => [attr.name, attr.value]),
        local: element.querySelector('.row-local')?.textContent,
      };
    });
    return {
      yvee: normalize(document.querySelector('#keyed-list')!),
      reference: normalize(document.querySelector('#reference-keyed-list')!),
    };
  });
}

test('matches standard DOM reconciliation and native event propagation traces', async ({ page }) => {
  await openKeyed(page);
  await installReference(page);

  for (const items of [
    [{ id: 'a', label: 'Alpha' }, { id: 'b', label: 'Beta' }, { id: 'c', label: 'Gamma' }, { id: 'd', label: 'Delta' }],
    [{ id: 'a', label: 'Alpha' }, { id: 'x', label: 'Xi' }, { id: 'b', label: 'Beta' }, { id: 'c', label: 'Gamma' }, { id: 'd', label: 'Delta' }],
    [{ id: 'a', label: 'Alpha' }, { id: 'x', label: 'Xi' }, { id: 'c', label: 'Gamma' }, { id: 'd', label: 'Delta' }],
    [{ id: 'c', label: 'Gamma' }, { id: 'x', label: 'Xi' }, { id: 'a', label: 'Alpha' }, { id: 'd', label: 'Delta' }],
    [{ id: 'x', label: 'Xi' }, { id: 'a', label: 'Alpha' }, { id: 'd', label: 'Delta' }, { id: 'c', label: 'Gamma' }],
    [],
    [{ id: 'b', label: 'Beta again' }],
  ]) {
    await applyItems(page, items);
    const lists = await normalizedLists(page);
    expect(lists.yvee).toEqual(lists.reference);
  }

  await applyItems(page, [{ id: 'a', label: 'Alpha' }, { id: 'b', label: 'Beta' }, { id: 'c', label: 'Gamma' }]);
  await page.evaluate(() => {
    const win = window as unknown as KeyedFixtureWindow;
    const attachTarget = (list: Element, target: string, sink: string[]) => {
      list.querySelector('[data-item-id="b"] .row-local')?.addEventListener('click', event => {
        sink.push(`target:${target}:${(event.target as Element).className}`);
      });
    };
    attachTarget(document.querySelector('#keyed-list')!, 'list', win.__yveeTrace!);
    attachTarget(win.__referenceList!, 'list', win.__referenceTrace!);
    document.querySelector<HTMLButtonElement>('#keyed-list [data-item-id="b"] .row-local')?.click();
    win.__referenceList?.querySelector<HTMLButtonElement>('[data-item-id="b"] .row-local')?.click();
  });
  const traces = await page.evaluate(() => {
    const win = window as unknown as KeyedFixtureWindow;
    return { yvee: win.__yveeTrace, reference: win.__referenceTrace };
  });
  expect(traces.yvee).toEqual(['capture:list:row-local', 'target:list:row-local', 'bubble:list:row-local']);
  expect(traces.reference).toEqual(traces.yvee);
  const listsAfterInteraction = await normalizedLists(page);
  expect(listsAfterInteraction.yvee).toEqual(listsAfterInteraction.reference);
});
