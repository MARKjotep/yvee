/** @jsxImportSource preact */
import renderToString from 'preact-render-to-string';
import { BooksPage } from './app';
export function render() { return renderToString(<><nav><a href="/books">Books</a></nav><BooksPage /></>); }
