import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';

type Row = { id: number; label: string };
export function mount(host: HTMLElement, keyed: boolean) {
  let set: (rows: Row[]) => void = () => {};
  function App() {
    const [rows, update] = useState<Row[]>([]);
    set = update;
    return React.createElement('ul', null, rows.map(row => React.createElement('li', { ...(keyed ? { key: row.id } : {}), 'data-row': row.id, 'aria-selected': row.selected ? 'true' : undefined }, row.label)));
  }
  const root = createRoot(host);
  flushSync(() => root.render(React.createElement(App)));
  return { setRows(rows: Row[]) { flushSync(() => set(rows)); }, dispose() { flushSync(() => root.unmount()); } };
}
