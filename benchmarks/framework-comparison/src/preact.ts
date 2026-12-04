import { h, render } from 'preact';
import { useState } from 'preact/hooks';

export function mount(root: HTMLElement, keyed: boolean) {
  let set: (rows: { id: number; label: string }[]) => void = () => {};
  function App() {
    const [rows, update] = useState<{ id: number; label: string }[]>([]);
    set = update;
    return h('ul', null, rows.map(row => h('li', { ...(keyed ? { key: row.id } : {}), 'data-row': row.id, 'aria-selected': row.selected ? 'true' : undefined }, row.label)));
  }
  render(h(App, null), root);
  return { get rows() { return []; }, setRows(rows: { id: number; label: string }[]) { set(rows); }, dispose() { render(null, root); } };
}
