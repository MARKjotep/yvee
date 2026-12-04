/** @jsxImportSource preact */
import { useState } from 'preact/hooks';
import { LocationProvider, Router, Route, useLocation } from 'preact-iso';

type Book = { id: number; title: string };
const isBook = (value: unknown): value is Book => typeof value === 'object' && value !== null &&
  'id' in value && typeof value.id === 'number' && 'title' in value && typeof value.title === 'string';

export function BooksPage() {
  const [count, setCount] = useState(0);
  const [books, setBooks] = useState<Book[]>([{ id: 1, title: 'Kindred' }]);
  const [notice, setNotice] = useState('');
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
    <button type="button" onClick={() => setCount(value => value + 1)}>Clicks: {count}</button>
    <form onSubmit={submit}><label>Book title <input name="title" required /></label><button type="submit">Save</button></form>
    <ul>{books.map(book => <li key={book.id}>{book.title}</li>)}</ul>
    <p role="status">{notice}</p>
  </main>;
}
function LoginPage() { return <main><h1>Sign in</h1><p>Access denied.</p></main>; }
function GuardedBooks() {
  const location = useLocation();
  if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('deny') === '1') {
    location.route('/login', true);
    return null;
  }
  return <BooksPage />;
}
export function App() {
  return <LocationProvider><nav><a href="/books">Books</a></nav><Router>
    <Route path="/books" component={GuardedBooks} />
    <Route path="/login" component={LoginPage} />
    <Route default component={LoginPage} />
  </Router></LocationProvider>;
}
