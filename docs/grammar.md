# Yvee grammar by example

This guide follows one small reading queue through five common tasks: showing a
finished-book count, listing titles, adding a title with a form, opening a book
route, and searching asynchronously. Each example is independently type-checked
by the [documentation example gate](../package.json).

## Counter: explicit state with a direct DOM binding

The counter owns one `State` value. A click handler assigns its next value, and
the renderer updates the text binding. No component class or subscription
cleanup is needed for this local value.

```tsx
import { State } from "yvee";

const finished = State(0);
const counter = (
  <button on={{ click: () => finished.value++ }}>
    Books finished: {finished}
  </button>
);
```

## List: choose the update boundary

For an ordinary short queue, one state containing the array keeps the example
compact. Changing the array replaces that bound region's children. If individual
rows change often and should retain their nodes, use one state per row instead;
the [routing guide](routing.md#spa-route-focus-and-announcements) shows that
form. No keyed reconciliation API is assumed here.

```tsx
import { State } from "yvee";

const titles = State(["The Left Hand of Darkness", "Kindred"]);
const queue = <ul>{titles}</ul>;
```

## Form: keep browser behavior

The form uses a label, `required`, native submit, `FormData`, and reset. The
browser continues to provide constraint validation and keyboard submission;
Yvee binds the queue state to the resulting list.

```tsx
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
```

## Route: a page controller has navigation lifetime

The route uses a `Page` class because it needs a URL pattern and page data.
Yvee constructs a page controller for navigation; this is not a component
function with a per-render hook lifecycle. Registering it makes the route
available to both the browser app and server renderer.

```tsx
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
```

## Async: declare dependencies and own cancellation

Search work uses `StateEffect` with an explicit query dependency. A newer query
aborts the previous run, and `isCurrent()` guards the commit. This example keeps
the returned cleanup so its owner can stop the effect when the search view is
removed.

```tsx
import { State, StateEffect } from "yvee";

const query = State("earthsea");
const matches = State<string[]>([]);
const stopSearch = await StateEffect<[string]>(
  async (update, term) => {
    const response = await fetch(`/api/books?q=${encodeURIComponent(term)}`, {
      signal: update.signal,
    });
    if (!response.ok) throw new Error(`Search failed: ${response.status}`);
    const titles = (await response.json()) as string[];
    if (update.isCurrent()) matches.value = titles;
  },
  [query],
  { init: true },
);

const searchResults = <ul>{matches}</ul>;
// Call stopSearch when this view's owner is disposed.
```

## What the examples show

| Task | Setup and owner | Update behavior | Browser or navigation behavior |
| --- | --- | --- | --- |
| Counter | One `State` in the local view | Assignment updates its text binding | Native button click |
| List | One array `State`; optionally one state per row | Whole-array binding replaces its region; row states can retain row nodes | Native list markup |
| Form | State plus a submit handler | Submit reads native `FormData`, assigns a new array, then resets controls | Labeling, required-field validation, keyboard submit, and reset stay browser-owned |
| Route | `Page` subclass, `@route`, and `app.register` | A navigation loads page data and renders its body | Route matching, page resources, history, SSR and navigation cleanup belong to the app/page lifecycle |
| Async search | Query state, `StateEffect`, explicit dependency, cleanup | New input supersedes and aborts the stale run; only current results commit | Uses `AbortSignal`; ownership must call the returned cleanup or pass a scope |

The ceremony grows where the semantics grow: a local value needs a state
source, routing needs a page controller and registration, and overlapping async
work needs cancellation and an owner. The form needs no framework form model to
retain native validation and submission behavior. These examples identify
those boundaries; they do not show a compatibility-safe API simplification that
would preserve the same guarantees. Keep the existing public exports and
deprecated aliases for 1.0, and defer `$` extraction as already decided.

For the detailed contracts, see [rendering](rendering.md), [state](state.md),
[routing](routing.md), and [forms and accessibility](accessibility.md).
