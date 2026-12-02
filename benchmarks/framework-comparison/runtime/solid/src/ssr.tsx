import { renderToString } from '@solidjs/web';
import { BooksPage } from './app';
export function render() { return renderToString(() => <><nav><a href="/books">Books</a></nav><BooksPage /></>); }
