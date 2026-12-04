// @docs-example source=docs/grammar.md fence=3 part=main
// @docs-example-body-start
import { State } from "yvee";

const titles = State<string[]>([]);
const addBook = (
  <>
    <form
      on={{
        submit(event) {
          event.preventDefault();
          const form = event.currentTarget as HTMLFormElement;
          const title = String(new FormData(form).get("title") ?? "").trim();
          if (!title) return;
          titles.value = [...titles.value, title];
          form.reset();
        },
      }}
    >
      <label>
        Book title
        <input name="title" required />
      </label>
      <button type="submit">Add book</button>
    </form>
    <ul>{titles}</ul>
  </>
);
// @docs-example-body-end

export {};
