import { useState, type FormEvent } from 'react';
import { BrowserRouter, Link, MemoryRouter, Navigate, Route, Routes } from 'react-router';

type Book = { id: number; title: string };
const isBook = (value: unknown): value is Book => typeof value === 'object' && value !== null &&
  'id' in value && typeof value.id === 'number' && 'title' in value && typeof value.title === 'string';

function BooksPage() {
  const [count, setCount] = useState(0);
  const [books, setBooks] = useState<Book[]>([{ id: 1, title: 'Kindred' }]);
  const [notice, setNotice] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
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
  const canRead = typeof location === 'undefined' || new URLSearchParams(location.search).get('deny') !== '1';
  return canRead ? <BooksPage /> : <Navigate to="/login" replace />;
}
export function App({ url = '/', ssr = false }: { url?: string; ssr?: boolean }) {
  const content = <>
    <nav><Link to="/books">Books</Link></nav>
    <Routes><Route path="/books" element={<GuardedBooks />} /><Route path="/login" element={<LoginPage />} /><Route path="*" element={<LoginPage />} /></Routes>
  </>;
  return ssr ? <MemoryRouter initialEntries={[url]}>{content}</MemoryRouter> : <BrowserRouter>{content}</BrowserRouter>;
}
export { BooksPage };
