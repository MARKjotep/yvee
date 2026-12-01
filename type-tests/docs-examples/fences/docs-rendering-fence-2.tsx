// @docs-example source=docs/rendering.md fence=2 part=main
// @docs-example-body-start
import type { DOMContext } from "yvee";

function Card(props: { title: string }, ...children: DOMContext[]) {
  return (
    <section>
      <h2>{props.title}</h2>
      {children}
    </section>
  );
}

const card = (
  <Card title="Hello">
    <p>Body</p>
  </Card>
);
// @docs-example-body-end

export {};
