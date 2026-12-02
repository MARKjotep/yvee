import { describe, expect, it } from "bun:test";
import { State, keyed } from "../../src";
import { Page, Yvee, route } from "../../src/yvee";
import { requestForm } from "../../src/yvee/platform/request";

type Book = { id: number; title: string };
type AppData = { canRead: boolean };

const isBook = (value: unknown): value is Book =>
  typeof value === "object" && value !== null &&
  "id" in value && typeof value.id === "number" &&
  "title" in value && typeof value.title === "string";

describe("composed reference example", () => {
  it("executes the getting-started reactive counter example", async () => {
    const count = State(0);
    const counter = <button on={{ click: () => count.value++ }}>Clicks: {count}</button>;

    @route("/")
    class CounterPage extends Page {
      override body() { return <main>{counter}</main>; }
    }

    const app = new Yvee({ id: "counter-example-root", history: false });
    app.register(CounterPage);
    const renderer = app.server();

    expect(await renderer({ url: "/" })).toContain('Clicks: <div id="counter-example-root-0-2">0</div>');
    count.value++;
    expect(await renderer({ url: "/" })).toContain('Clicks: <div id="counter-example-root-0-2">1</div>');
  });

  it("renders the documented getting-started routes and shared shell", async () => {
    @route("/")
    class HomePage extends Page {
      override head() { return { title: "Home" }; }
      override body() {
        return <main><h1>Hello from Yvee</h1><a href="/about">About</a></main>;
      }
    }

    @route("/about")
    class AboutPage extends Page {
      override body() {
        return <main><h1>About</h1><a href="/">Home</a></main>;
      }
    }

    const app = new Yvee({ id: "getting-started-root", history: false });
    app.register(HomePage, AboutPage);
    app.Main((content) => <div class="app-shell">{content}</div>);

    const renderer = app.server();
    const home = await renderer({ url: "/" });
    const about = await renderer({ url: "/about" });

    expect(home).toContain('class="app-shell"');
    expect(home).toContain("Hello from Yvee");
    expect(home).toContain("<title data-yv=");
    expect(home).toContain("Home</title>");
    expect(home).toContain('href="/about"');
    expect(about).toContain('class="app-shell"');
    expect(about).toContain("<h1>About</h1>");
    expect(about).toContain('href="/"');
  });

  it("submits a validated form, renders keyed state, and applies an SSR route guard", async () => {
    const books = State<readonly Book[]>([{ id: 1, title: "Kindred" }]);
    const notice = State("");
    let requestedBody: unknown;
    const fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      requestedBody = init?.body;
      return new Response(JSON.stringify({ id: 2, title: "Earthsea" }), {
        status: 201,
        headers: { "content-type": "application/json" },
      });
    }) as unknown as typeof globalThis.fetch;

    async function submitBook(event: SubmitEvent) {
      event.preventDefault();
      const form = event.currentTarget as HTMLFormElement;
      const title = String(new FormData(form).get("title") ?? "").trim();
      const result = await requestForm<Book>("/api/books", {
        data: { title }, fetch, validate: isBook,
      });
      if (!result.ok || !result.data) {
        notice.value = result.error ?? "Could not save book";
        return;
      }
      books.value = [...books.value, result.data];
      notice.value = `Saved ${result.data.title}`;
      form.reset();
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
            <ul>{keyed(books, {
              key: book => book.id,
              render: ({ item }) => <li>{item.value.title}</li>,
            })}</ul>
            <p>{notice}</p>
          </main>
        );
      }
    }

    const app = new Yvee<AppData>({ history: false, id: "reference-root" });
    app.register(BooksPage);
    app.use(({ data }) => data.canRead ? { kind: "allow" } : { kind: "stop" });

    const previousFormData = Object.getOwnPropertyDescriptor(globalThis, "FormData");
    let prevented = false;
    let reset = false;
    class TestFormData {
      get(name: string) { return name === "title" ? "Earthsea" : null; }
    }
    Object.defineProperty(globalThis, "FormData", {
      configurable: true,
      value: TestFormData,
    });
    try {
      await submitBook({
        preventDefault() { prevented = true; },
        currentTarget: { reset() { reset = true; } },
      } as unknown as SubmitEvent);
    } finally {
      if (previousFormData) Object.defineProperty(globalThis, "FormData", previousFormData);
      else Reflect.deleteProperty(globalThis, "FormData");
    }

    expect(prevented).toBe(true);
    expect(reset).toBe(true);
    expect(JSON.parse(String(requestedBody))).toEqual({ title: "Earthsea" });
    expect(notice.value).toBe("Saved Earthsea");

    const renderer = app.server();
    const allowed = await renderer({ url: "/books", data: { canRead: true } });
    expect(allowed).toContain("Kindred");
    expect(allowed).toContain("Earthsea");
    expect(allowed).toContain("Saved Earthsea");
    const denied = await renderer.withStatus({ url: "/books", data: { canRead: false } });
    expect(denied.status).toBe(403);
  });
});
