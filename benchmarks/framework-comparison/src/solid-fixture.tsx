import { For, createSignal } from 'solid-js';
import { render } from '@solidjs/web';

type InputRow = { id: number; label: string; selected?: boolean };

export function mountSolidComparison(host: HTMLElement, keyed: boolean) {
  const [rows, setRows] = createSignal<InputRow[]>([]);
  const row = (item: () => InputRow) => (
    <li data-row={item().id} aria-selected={item().selected ? 'true' : undefined}>{item().label}</li>
  );
  const list = () => keyed
    ? <ul><For each={rows()} keyed={item => item.id}>{item => row(item)}</For></ul>
    : <ul><For each={rows()} keyed={false}>{item => row(item)}</For></ul>;
  const dispose = render(list, host);

  return {
    setRows(next: InputRow[]) { setRows(next); },
    dispose,
  };
}
