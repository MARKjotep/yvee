import { State } from '../../../src/core/state/stateful.core';
import { mountRoot } from '../../../src/yvee/client/mount';

type InputRow = { id: number; label: string; selected?: boolean };

window.mountComparisonApp = async (host: HTMLElement) => {
  const rows = State<unknown[]>([]);
  const rowList = <ul>{rows}</ul>;
  const root = State<unknown[]>([rowList]);
  await mountRoot({ element: host, id: 'framework-comparison-yvee-unkeyed', root, hydrate: false });
  return {
    setRows(next: InputRow[]) {
      rows.value = next.map(row =>
        <li data-row={row.id} aria-selected={row.selected ? 'true' : undefined}>{row.label}</li>,
      );
    },
    dispose() { rows.value = []; root.value = []; host.replaceChildren(); },
  };
};
