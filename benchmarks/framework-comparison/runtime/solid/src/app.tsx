import { For, Show, createEffect, createMemo, createSignal } from 'solid-js';
import { createRouter, useLocation, useNavigate } from '@solidjs/router';

type Book = { id: number; title: string };
const isBook = (value: unknown): value is Book => typeof value === 'object' && value !== null &&
  'id' in value && typeof value.id === 'number' && 'title' in value && typeof value.title === 'string';

export function BooksPage() {
  const [count, setCount] = createSignal(0);
  const [books, setBooks] = createSignal<Book[]>([{ id: 1, title: 'Kindred' }]);
  const [notice, setNotice] = createSignal('');
  async function submit(event: SubmitEvent) {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const title = String(new FormData(form).get('title') ?? '').trim();
    const response = await fetch('/api/books', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title }) });
    const value: unknown = await response.json();
    if (!isBook(value)) { setNotice('Invalid book response'); return; }
    setBooks(current => [...current, value]);
    setNotice(`Saved ${value.title}`);
    form.reset();
  }
  return <main>
    <h1>Books</h1>
    <button type="button" onClick={() => setCount(value => value + 1)}>Clicks: {count()}</button>
    <form onSubmit={submit}><label>Book title <input name="title" required /></label><button type="submit">Save</button></form>
    <ul><For each={books()}>{book => <li>{book.title}</li>}</For></ul>
    <p role="status">{notice()}</p>
  </main>;
}
function LoginPage() { return <main><h1>Sign in</h1><p>Access denied.</p></main>; }
function GuardedBooks() {
  const location = useLocation();
  const navigate = useNavigate();
  const denied = createMemo(() => location.query.deny === '1');
  createEffect(() => denied(), isDenied => { if (isDenied) navigate('/login', { replace: true }); });
  return <Show when={!denied()}><BooksPage /></Show>;
}
function Home() { return <LoginPage />; }
const FixtureRouter = createRouter({ routes: [
  { path: '/books', component: GuardedBooks },
  { path: '/login', component: LoginPage },
  { path: '*404', component: Home },
] });
export function App() {
  return <FixtureRouter>{props => <><nav><a href="/books">Books</a></nav>{props.children}</>}</FixtureRouter>;
}
