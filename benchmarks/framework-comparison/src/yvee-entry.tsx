import { State } from '../../../src/core/state/stateful.core';
import { keyed } from '../../../src/dom/render/keyed.dom';
import { mountRoot } from '../../../src/yvee/client/mount';

type InputRow = { id: number; label: string; selected?: boolean };
type Row = { id: number; label: ReturnType<typeof State<string>>; selected: ReturnType<typeof State<boolean>> };

window.mountComparisonApp = async (host: HTMLElement) => {
  const rows = State<Row[]>([]);
  const rowList = <ul>{keyed(rows, {
    key: row => row.id,
    render: ({ item }) => <li data-row={item.value.id} aria-selected={item.value.selected}>{item.value.label}</li>,
  })}</ul>;
  const root = State<unknown[]>([rowList]);
  await mountRoot({ element: host, id: 'framework-comparison-yvee', root, hydrate: false });
  return {
    setRows(next: InputRow[]) {
      const existing = new Map(rows.value.map(row => [row.id, row]));
      const nextRows = next.map(value => {
        const row = existing.get(value.id) ?? { id: value.id, label: State(value.label), selected: State(Boolean(value.selected)) };
        row.label.value = value.label;
        row.selected.value = Boolean(value.selected);
        return row;
      });
      rows.value = nextRows;
    },
    dispose() { rows.value = []; root.value = []; host.replaceChildren(); },
  };
};
