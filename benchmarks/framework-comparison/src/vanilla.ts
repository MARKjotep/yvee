export function mount(root: HTMLElement, keyed: boolean) {
  let rows: { id: number; label: string }[] = [];
  function paint() {
    const fragment = document.createDocumentFragment();
    for (const row of rows) {
      const li = document.createElement('li');
      li.dataset.row = String(row.id);
      li.textContent = row.label;
      if (row.selected) li.setAttribute('aria-selected', 'true');
      fragment.append(li);
    }
    root.replaceChildren(fragment);
  }
  return {
    get rows() { return rows; },
    setRows(next: typeof rows) { rows = next; paint(); },
    dispose() { root.replaceChildren(); rows = []; },
  };
}
