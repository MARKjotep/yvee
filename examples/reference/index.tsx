import { Page, State, Yvee, keyed, requestForm, route } from "yvee";

type Book = { id: number; title: string };
type AppData = { canRead: boolean };

const books = State<readonly Book[]>([]);
const message = State("");
const rows = keyed(books, {
  key: book => book.id,
  render: ({ item, index }) => <li>{index.value + 1}: {item.value.title}</li>,
});

const isBook = (value: unknown): value is Book =>
  typeof value === "object" && value !== null &&
  "id" in value && typeof value.id === "number" &&
  "title" in value && typeof value.title === "string";

async function submitBook(event: SubmitEvent) {
  event.preventDefault();
  const form = event.currentTarget as HTMLFormElement;
  const title = String(new FormData(form).get("title") ?? "").trim();
  const result = await requestForm<Book>("/api/books", {
    data: { title }, validate: isBook,
  });
  if (result.ok && result.data) {
    books.value = [...books.value, result.data];
    message.value = `Saved ${result.data.title}`;
    form.reset();
  }
}

@route("/books")
class BooksPage extends Page<AppData> {
  override body() {
    return (
      <main>
        <form on={{ submit: submitBook }}>
          <label>Book title<input name="title" required /></label>
          <button type="submit">Save</button>
        </form>
        <ul>{rows}</ul>
        <p>{message}</p>
        {/* @ts-expect-error Native input attributes remain checked in TSX. */}
        <input unknownAttribute="nope" />
      </main>
    );
  }
}

const app = new Yvee<AppData>({ history: false });
app.register(BooksPage);
app.use(({ data }) => data.canRead ? { kind: "allow" } : { kind: "stop" });
const serverHTML: Promise<string> = app.server()({
  url: "/books", data: { canRead: true },
});

// @ts-expect-error State-backed keyed items keep their declared item shape.
books.value = [{ id: "two", title: "Invalid id" }];
// @ts-expect-error The route guard sees the declared application data shape.
app.use(({ data }) => data.canRead ? data.missing : { kind: "stop" });

void serverHTML;
