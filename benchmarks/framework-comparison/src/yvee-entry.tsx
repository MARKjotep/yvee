import { State } from '../../../src/core/state/stateful.core';
import { keyed } from '../../../src/dom/render/keyed.dom';
import { mountRoot } from '../../../src/yvee/client/mount';

type InputRow = { id: number; label: string; selected?: boolean };
type Row = { id: ReturnType<typeof State<number>>; key: number; label: ReturnType<typeof State<string>>; selected: ReturnType<typeof State<boolean>> };

window.mountComparisonApp = async (host: HTMLElement, _keyed: boolean, syntheticPositional = false) => {
  const rows = State<Row[]>([]);
  const rowList = <ul>{keyed(rows, {
    key: row => row.key,
    render: ({ item }) => <li data-row={item.value.id} aria-selected={item.value.selected}>{item.value.label}</li>,
  })}</ul>;
  const root = State<unknown[]>([rowList]);
  await mountRoot({ element: host, id: 'framework-comparison-yvee', root, hydrate: false });
  return {
    setRows(next: InputRow[]) {
      const existing = new Map(rows.value.map(row => [row.id.value, row]));
      const nextRows = next.map((value, index) => {
        const row = syntheticPositional
          ? rows.value[index]
          : existing.get(value.id);
        const nextRow = row ?? { id: State(value.id), key: 0, label: State(value.label), selected: State(Boolean(value.selected)) };
        nextRow.id.value = value.id;
        nextRow.key = syntheticPositional ? index : value.id;
        nextRow.label.value = value.label;
        nextRow.selected.value = Boolean(value.selected);
        return nextRow;
      });
      rows.value = nextRows;
    },
    dispose() { rows.value = []; root.value = []; host.replaceChildren(); },
  };
};
