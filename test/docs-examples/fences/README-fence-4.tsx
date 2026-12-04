// @docs-example source=README.md fence=4 part=main
// @docs-example-body-start
import type { DOMContext } from "yvee";

function Card(props: { title: string }, ...children: DOMContext[]) {
  return (
    <article class="card">
      <h2>{props.title}</h2>
      {children}
    </article>
  );
}

const view = (
  <Card title="Hello">
    <p>Body</p>
  </Card>
);
// @docs-example-body-end

export {};
