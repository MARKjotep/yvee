import { createApp, h, ref, type App } from 'vue';

type Row = { id: number; label: string };
export function mount(host: HTMLElement, keyed: boolean) {
  const rows = ref<Row[]>([]);
  const app: App = createApp({ render: () => h('ul', null, rows.value.map(row => h('li', { ...(keyed ? { key: row.id } : {}), 'data-row': row.id, 'aria-selected': row.selected ? 'true' : undefined }, row.label))) });
  app.mount(host);
  return { setRows(next: Row[]) { rows.value = next; }, dispose() { app.unmount(); } };
}
