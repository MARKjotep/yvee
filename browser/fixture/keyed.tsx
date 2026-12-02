import { State, keyed } from '../../src';

export const keyedMetrics = { factories: 0, ready: 0, cleanup: 0, disconnectedCleanup: 0 };
export const keyedControl = {
  delayedFactories: new Set<string>(),
  delayedReady: new Set<string>(),
  failedReadyOnce: new Set<string>(),
  cleanupThrows: new Set<string>(),
  factoryWaiters: new Map<string, () => void>(),
  readyWaiters: new Map<string, () => void>(),
  initialWrite: false,
  initialWriteStarted: false,
};
export const keyedItems = State<Array<{ id: string | number; label: string }>>([
  { id: 'a', label: 'Alpha' },
  { id: 'b', label: 'Beta' },
  { id: 'c', label: 'Gamma' },
]);
type KeyedBenchmarkRow = { id: number; label: ReturnType<typeof State<string>>; selected: ReturnType<typeof State<boolean>> };
export const keyedBenchmarkItems = State<KeyedBenchmarkRow[]>([]);
export const keyedBenchmarkSelected = State<number | null>(null);
export const keyedView = State<unknown>(null);
export const keyedSweep = State(0);
export const tableItems = State<Array<{ id: string; label: string }>>([
  { id: 'one', label: 'One' },
  { id: 'two', label: 'Two' },
]);
export const repairItems = State<Array<{ id: string; label: string }>>([
  { id: 'repair', label: 'Repair' },
]);
export const leftItems = State<Array<{ id: string; label: string }>>([
  { id: 'a', label: 'Left A' },
  { id: 'b', label: 'Left B' },
]);
export const rightItems = State<Array<{ id: string; label: string }>>([
  { id: 'a', label: 'Right A' },
  { id: 'b', label: 'Right B' },
]);
export const leftNestedItems = State<Array<{ id: string; label: string }>>([
  { id: 'n1', label: 'Nested 1' },
]);
export const rightNestedItems = State<Array<{ id: string; label: string }>>([
  { id: 'n1', label: 'Nested 1' },
]);

export function setKeyedItems(items: readonly { id: string | number; label: string }[]) {
  keyedItems.value = [...items];
}

function keyedTree() {
  return <ul id="keyed-list">{keyed(keyedItems, {
    key: item => item.id,
    async render({ item, index }) {
      keyedMetrics.factories++;
      const id = String(item.value.id);
      if (keyedControl.initialWrite && !keyedControl.initialWriteStarted && typeof window !== 'undefined') {
        keyedControl.initialWriteStarted = true;
        await new Promise<void>(resolve => setTimeout(() => {
          keyedItems.value = [{ id: 'initial-latest', label: 'Latest initial row' }];
          keyedControl.initialWrite = false;
          resolve();
        }, 0));
      } else if (keyedControl.delayedFactories.has(id)) {
        await new Promise<void>(resolve => keyedControl.factoryWaiters.set(id, resolve));
      }
      const local = State(0);
      return <li data-item-id={item.value.id} on={{
        async ready(this: HTMLElement) {
          if (keyedControl.delayedReady.has(id)) await new Promise<void>(resolve => keyedControl.readyWaiters.set(id, resolve));
          if (keyedControl.failedReadyOnce.has(id)) {
            keyedControl.failedReadyOnce.delete(id);
            throw new Error(`keyed ready failed: ${id}`);
          }
          keyedMetrics.ready++;
          const row = this;
          return () => {
            keyedMetrics.cleanup++;
            if (!row.isConnected) keyedMetrics.disconnectedCleanup++;
            if (keyedControl.cleanupThrows.has(id)) throw new Error(`keyed cleanup failed: ${id}`);
          };
        },
      }}>
        <span class="row-value">{item}</span>
        <span class="row-index">{index}</span>
        <input class="row-input" value={item.value.label} />
        <video class="row-video" muted playsinline />
        <button class="row-local" on={{ click() { local.value++; } }}>{local}</button>
      </li>;
    },
  })}</ul>;
}

function keyedBenchmarkTree() {
  return <ul id="keyed-benchmark-list">{keyed(keyedBenchmarkItems, {
    key: row => row.id,
    render: ({ item }) => <li data-bench-id={item.value.id} aria-selected={item.value.selected}>
      <span class="benchmark-label">{item.value.label}</span>
    </li>,
  })}</ul>;
}

export function setKeyedBenchmarkMode() {
  keyedView.value = keyedBenchmarkTree();
}

export function makeKeyedBenchmarkRows(count: number): KeyedBenchmarkRow[] {
  return Array.from({ length: count }, (_, id) => ({
    id,
    label: State(`row-${id}`),
    selected: State(false),
  }));
}

export function keyedTableTree() {
  return <table id="keyed-table"><tbody id="keyed-table-body">{keyed(tableItems, {
    key: item => item.id,
    render: ({ item, index }) => <tr data-table-id={item.value.id}>
      <td class="table-value">{item}</td><td class="table-index">{index}</td>
    </tr>,
  })}</tbody></table>;
}

export function keyedParserRepairTree() {
  return <table id="repair-table"><tbody id="repair-table-body">{keyed(repairItems, {
    key: item => item.id,
    render: ({ item }) => <td data-repair-id={item.value.id}>{item}</td>,
  })}</tbody></table>;
}

function siblingList(id: 'left' | 'right') {
  const items = id === 'left' ? leftItems : rightItems;
  const nested = id === 'left' ? leftNestedItems : rightNestedItems;
  return <ul id={`${id}-keyed-list`}>{keyed(items, {
    key: item => item.id,
    render: ({ item }) => <li data-parent-row={`${id}-${item.value.id}`}>
      <span class="parent-value">{item}</span>
      <ul class="nested-keyed-list">{keyed(nested, {
        key: child => child.id,
        render: ({ item: child }) => <li data-nested-id={`${id}-${child.value.id}`}>{child}</li>,
      })}</ul>
    </li>,
  })}</ul>;
}

export function keyedNestedAndSiblingsTree() {
  return <section id="keyed-sibling-owner">{siblingList('left')}{siblingList('right')}</section>;
}

export function setKeyedMode(mode: 'keyed' | 'plain') {
  keyedView.value = mode === 'keyed'
    ? keyedTree()
    : <ul id="keyed-list">{keyedItems.value.map(item => <li data-item-id={item.id}>{item.label}</li>)}</ul>;
}

if (typeof window !== 'undefined') {
  const search = new URLSearchParams(window.location.search);
  if (search.has('keyed-initial-write')) keyedControl.initialWrite = true;
  Object.assign(window, { __keyedFixture: {
    keyedItems, keyedMetrics, keyedControl, keyedView, keyedSweep,
    tableItems, repairItems, leftItems, rightItems, leftNestedItems, rightNestedItems,
    setKeyedItems, setKeyedMode, keyedBenchmarkItems, keyedBenchmarkSelected,
    setKeyedBenchmarkMode, makeKeyedBenchmarkRows,
  } });
}
