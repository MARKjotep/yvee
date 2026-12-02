// @docs-example source=docs/rendering.md fence=15 part=main
// @docs-example-body-start
import { State, keyed } from "yvee";

const todos = State([
  { id: "write", title: "Write" },
  { id: "review", title: "Review" },
]);

const list = (
  <ul>
    {keyed(todos, {
      key: todo => todo.id,
      render: ({ item, index }) => (
        <li>{item.value.title} (position {index})</li>
      ),
    })}
  </ul>
);
// @docs-example-body-end
