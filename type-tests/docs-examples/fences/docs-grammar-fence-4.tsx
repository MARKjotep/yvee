// @docs-example source=docs/grammar.md fence=4 part=main
// @docs-example-body-start
import { Page, Yvee, route } from "yvee";

@route("/books/:id")
class BookPage extends Page<{ title: string }> {
  override async fetch() {
    return { title: `Book ${this.params.id}` };
  }

  override body() {
    return (
      <main>
        <h1>{this.data.title}</h1>
        <a href="/">Back to reading queue</a>
      </main>
    );
  }
}

const app = new Yvee({ id: "app-root", history: true });
app.register(BookPage);
// @docs-example-body-end

export {};
