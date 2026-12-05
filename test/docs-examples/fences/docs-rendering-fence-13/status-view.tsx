// @docs-example source=docs/rendering.md fence=13 part=status-view.tsx
// @docs-example-body-start
import type { StatusPage } from "./page";

export const head = ({ page }: { page: StatusPage }) => (
  <title>{page.title}</title>
);

export default function View({ page }: { page: StatusPage }) {
  return (
    <main>
      <h1>Status</h1>
      <button on={{ click: () => { page.title.value = "Updated"; } }}>
        Update title
      </button>
    </main>
  );
}
// @docs-example-body-end
