import { renderToString } from 'react-dom/server';
import { App } from './app';
export function render(url: string) { return renderToString(<App url={url} ssr />); }
