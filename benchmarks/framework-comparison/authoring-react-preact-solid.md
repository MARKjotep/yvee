# React, Preact and Solid authoring comparison

This compares the same small application behaviors covered by Yvee's [composed reference example](../../test/yvee/reference-examples.test.tsx): a counter, a keyed book list, a validated form, a guarded `/books` route, and an HTML server render. The fenced snippets explain the APIs and are not verbatim app files; the isolated [React](runtime/react/), [Preact](runtime/preact/) and [Solid](runtime/solid/) apps exercise equivalent observable behavior in SSR and Chromium. This is an authoring comparison, not a performance study.

## Scope and local package evidence

The repository pins these packages for development fixtures only: React and React DOM `19.3.1`; `react-router` `8.5.3`; Preact `11.2.0`, `preact-iso` `2.12.2`, and `preact-render-to-string` `6.8.3`; Solid `2.0.4` and `@solidjs/router` `2.0.1`. The fixtures use Vite `8.4.1` and Playwright `1.65.2`; exact declarations and resolutions are in [`package.json`](../../package.json) and [`bun.lock`](../../bun.lock). None of these are Yvee runtime dependencies. React Router and the Preact/Solid router and SSR packages are separate development integrations. The Solid example follows the installed Router 2 factory API.

All examples assume the same outcome: the counter starts at zero and increments; valid books appear as list items keyed by book ID; blank titles are rejected by native required-field validation and accepted titles are checked against the response shape; users without permission are sent to `/login`; and server rendering produces the initial HTML. The API call below is represented by `createBook`; it should be implemented by the app. A client-side route guard is a navigation/UI rule, not authorization for protected server data or mutations. Check authorization on the server as well.

```ts
type Book = { id: number; title: string };
const isBook = (value: unknown): value is Book =>
  typeof value === "object" && value !== null &&
  "id" in value && typeof value.id === "number" &&
  "title" in value && typeof value.title === "string";
declare function createBook(title: string): Promise<unknown>;
```

## React

**Packages/setup:** React, React DOM and React Router are pinned above. The example uses declarative `Routes`/`Route` and `Navigate`; the fixture also has a Vite SSR request handler. The route redirect is client navigation and does not authorize server/API access. Configure TypeScript JSX for React in the application build.

```tsx
import { useState, type FormEvent } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import { renderToString } from "react-dom/server";

function BooksPage() {
  const [count, setCount] = useState(0);
  const [books, setBooks] = useState<Book[]>([{ id: 1, title: "Kindred" }]);
  const [notice, setNotice] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const title = String(new FormData(form).get("title") ?? "").trim();
    const value: unknown = await createBook(title);
    if (!isBook(value)) { setNotice("Invalid book response"); return; }
    setBooks(current => [...current, value]);
    setNotice(`Saved ${value.title}`);
    form.reset();
  }

  return <main>
    <button onClick={() => setCount(value => value + 1)}>Clicks: {count}</button>
    <form onSubmit={submit}>
      <label>Book title <input name="title" required /></label>
      <button type="submit">Save</button>
    </form>
    <ul>{books.map(book => <li key={book.id}>{book.title}</li>)}</ul>
    <p>{notice}</p>
  </main>;
}

declare const appCanRead: boolean; // supplied by the app's session/auth integration
function LoginPage() { return <main><h1>Sign in</h1></main>; }

function RequireReader({ canRead }: { canRead: boolean }) {
  return canRead ? <BooksPage /> : <Navigate to="/login" replace />;
}

const routes = <BrowserRouter><Routes>
  <Route path="/books" element={<RequireReader canRead={appCanRead} />} />
  <Route path="/login" element={<LoginPage />} />
</Routes></BrowserRouter>;

// In a server request handler, render a page tree for the selected URL:
const html = renderToString(<BooksPage />);
```

`useState` infers the numeric counter from `0`; the explicit `Book[]` annotation communicates the collection shape. State belongs to the rendered component instance. `key={book.id}` gives React stable child identity as the array changes. The browser's `required` constraint blocks empty submissions before `submit`; the type guard validates the returned data shape. For a server-aware route, choose a router/server mode and resolve the auth decision in its request handling path rather than relying on `Navigate` during static rendering.

## Preact

**Packages/setup:** Preact `11.2.0`, `preact-iso` `2.12.2`, and `preact-render-to-string` `6.8.3` are pinned as development dependencies. Preact's TypeScript/JSX setup needs its JSX import source/configuration; it is not a React JSX runtime. The browser guard is for navigation and must be paired with server authorization.

```tsx
import { useState } from "preact/hooks";
import { LocationProvider, Router, Route, useLocation } from "preact-iso";
import { renderToString } from "preact-render-to-string";

function BooksPage() {
  const [count, setCount] = useState(0);
  const [books, setBooks] = useState<Book[]>([{ id: 1, title: "Kindred" }]);
  const [notice, setNotice] = useState("");

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const title = String(new FormData(form).get("title") ?? "").trim();
    const value: unknown = await createBook(title);
    if (!isBook(value)) { setNotice("Invalid book response"); return; }
    setBooks(current => [...current, value]);
    setNotice(`Saved ${value.title}`);
    form.reset();
  }

  return <main>
    <button onClick={() => setCount(value => value + 1)}>Clicks: {count}</button>
    <form onSubmit={submit}>
      <label>Book title <input name="title" required /></label>
      <button type="submit">Save</button>
    </form>
    <ul>{books.map(book => <li key={book.id}>{book.title}</li>)}</ul>
    <p>{notice}</p>
  </main>;
}

declare const appCanRead: boolean; // supplied by the app's session/auth integration
function LoginPage() { return <main><h1>Sign in</h1></main>; }

function GuardedBooks() {
  const location = useLocation();
  if (!appCanRead) { location.route("/login", true); return null; }
  return <BooksPage />;
}

const routes = <LocationProvider><Router>
  <Route path="/books" component={GuardedBooks} />
  <Route path="/login" component={LoginPage} />
</Router></LocationProvider>;

// Server request handler, after it has selected/authorized the page:
const html = renderToString(<BooksPage />);
```

Preact's `useState` infers the counter and, with the explicit annotation, the book array. State is owned by the function component's hook sequence. `key={book.id}` supplies stable list identity. The browser form constraint and runtime response guard provide the same input/output checks as the React example. `preact-iso` supports isomorphic route matching/prerendering, but the shown conditional guard is application logic; server authorization and redirect/status handling belong in the request integration.

## Solid

**Packages/setup:** Solid and `@solidjs/router` `2.0.1` are pinned as development dependencies. This installed router uses `createRouter` with a route-definition array. Configure the Solid JSX transform; the fixture uses the official `@solidjs/vite-plugin`. The client guard is navigation/UI logic and does not protect server data.

```tsx
import { For, Show, createEffect, createMemo, createSignal } from "solid-js";
import { createRouter, useLocation, useNavigate } from "@solidjs/router";
import { renderToString } from "@solidjs/web";

function BooksPage() {
  const [count, setCount] = createSignal(0);
  const [books, setBooks] = createSignal<Book[]>([{ id: 1, title: "Kindred" }]);
  const [notice, setNotice] = createSignal("");

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const title = String(new FormData(form).get("title") ?? "").trim();
    const value: unknown = await createBook(title);
    if (!isBook(value)) { setNotice("Invalid book response"); return; }
    setBooks(current => [...current, value]);
    setNotice(`Saved ${value.title}`);
    form.reset();
  }

  return <main>
    <button onClick={() => setCount(value => value + 1)}>Clicks: {count()}</button>
    <form onSubmit={submit}>
      <label>Book title <input name="title" required /></label>
      <button type="submit">Save</button>
    </form>
    <ul><For each={books()}>{book => <li>{book.title}</li>}</For></ul>
    <p>{notice()}</p>
  </main>;
}

function GuardedBooks() {
  const location = useLocation();
  const navigate = useNavigate();
  const denied = createMemo(() => location.query.deny === "1");
  createEffect(() => denied(), isDenied => {
    if (isDenied) navigate("/login", { replace: true });
  });
  return <Show when={!denied()}><BooksPage /></Show>;
}

function LoginPage() { return <main><h1>Sign in</h1></main>; }

const Router = createRouter({ routes: [
  { path: "/books", component: GuardedBooks },
  { path: "/login", component: LoginPage },
  { path: "*404", component: LoginPage },
] });
const routes = <Router>{props => props.children}</Router>;

// Synchronous server render for the initial page tree:
const html = renderToString(() => <BooksPage />);
```

`createSignal` infers the counter type; the book signal is annotated as `Book[]`. Signal values are read by calling their getters. The component's render establishes reactive owners and dependencies; writes update dependent expressions. `<For>` maps the current items and maintains item-based list behavior, so the example does not add explicit JSX keys. Solid's router supports route redirects, while SolidStart is the server framework option for request-aware routing; authorization should happen in protected server data functions before sensitive data is returned. `renderToString` produces an initial HTML string; use the framework's hydration path when making that page interactive.

## Outcome and evidence notes

| Behavior | React | Preact | Solid |
| --- | --- | --- | --- |
| Counter | Component `useState` | Component `useState` | `createSignal` getter/setter |
| Keyed book list | `key={book.id}` | `key={book.id}` | `<For>` item mapping |
| Validated form | Native `required`, response type guard | Native `required`, response type guard | Native `required`, response type guard |
| Guarded route | Router route element and `<Navigate>` | `preact-iso` route plus guard component | Solid Router 2 route factory and `useNavigate` |
| SSR page | React DOM `renderToString` | `preact-render-to-string` `renderToString` | `@solidjs/web` `renderToString` |

The shared observed output is a button labeled `Clicks: 0` initially, the initial `Kindred` list item, the title input and Save button, a saved-book notice after valid submission, denial of the protected book view, and initial HTML from the server render. All three isolated fixtures pass allowed and denied SSR checks plus Chromium interaction checks with Playwright Chromium `159.0.8154.6` and Bun `1.4.5`; see each app's `verify` script and [T662](../../.ai/archive/yvee-0.2.0-roadmap/reports/T662.md). React, Preact and Solid Router redirect denied client navigation to `/login`; their fixture request hosts return HTTP 302 before rendering a denied direct request. This status is an example-host policy and does not authorize API data or mutations.

### Official references

- React: [`useState`](https://react.dev/reference/react/useState), [rendering lists and keys](https://react.dev/learn/rendering-lists), [React DOM form](https://react.dev/reference/react-dom/components/form), [React Router `Navigate`](https://reactrouter.com/api/components/Navigate), [React DOM `renderToString`](https://react.dev/reference/react-dom/server/renderToString).
- Preact: [Hooks and `useState`](https://preactjs.com/guide/v11/hooks/), [TypeScript/JSX setup](https://preactjs.com/guide/v11/typescript/), [preact-iso routing and location navigation](https://preactjs.com/guide/v11/preact-iso/), [server-side rendering](https://preactjs.com/guide/v11/server-side-rendering/).
- Solid: [`createSignal`](https://docs.solidjs.com/reference/solid-js/reactivity/create-signal/), [list rendering](https://docs.solidjs.com/concepts/control-flow/list-rendering), [Router 2 `createRouter`](https://docs.solidjs.com/reference/solid-router/router-factory/), [navigation primitives](https://docs.solidjs.com/reference/solid-router/navigation/), [`renderToString`](https://docs.solidjs.com/reference/solid-web/rendering-ssr/render-to-string/).
- Local baseline and versions: [Yvee reference test](../../test/yvee/reference-examples.test.tsx), [`package.json`](../../package.json), [`bun.lock`](../../bun.lock).
