import { createServer as createViteServer } from 'vite';
import solid from '@solidjs/vite-plugin';
import { readFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const fixturePlugin = {
  name: 'solid-fixture-server',
  configureServer(server: { middlewares: { use: (handler: (req: any, res: any, next: () => void) => void) => void }; ssrLoadModule: (id: string) => Promise<any>; ssrFixStacktrace: (error: Error) => void; transformIndexHtml: (url: string, html: string) => Promise<string> }) {
    server.middlewares.use((req, res, next) => {
      void (async () => {
        const url = new URL(req.url ?? '/', 'http://localhost');
        if (url.pathname === '/api/books' && req.method === 'POST') {
          let body = ''; for await (const chunk of req) body += chunk;
          const { title } = JSON.parse(body) as { title: string };
          res.setHeader('content-type', 'application/json');
          res.end(JSON.stringify(title === 'Bad response' ? { id: 'bad', title } : { id: 2, title })); return;
        }
        if (url.pathname === '/books') {
          if (url.searchParams.get('deny') === '1') {
            res.statusCode = 302; res.setHeader('location', '/login'); res.end('Redirecting to /login'); return;
          }
          try {
            const { render } = await server.ssrLoadModule('/src/ssr.tsx');
            const html = await server.transformIndexHtml('/books', (await readFile(`${import.meta.dir}/index.html`, 'utf8')).replace('<!--ssr-->', render()));
            res.statusCode = 200; res.setHeader('content-type', 'text/html'); res.end(html); return;
          } catch (error) { server.ssrFixStacktrace(error as Error); res.statusCode = 500; res.end(String(error)); return; }
        }
        next();
      })();
    });
  },
};
const vite = await createViteServer({ root: import.meta.dir, configFile: false, plugins: [solid(), fixturePlugin], appType: 'custom', server: { host: '127.0.0.1' } });
await vite.listen();
const address = vite.httpServer?.address(); if (!address || typeof address === 'string') throw new Error('Could not bind fixture server');
const origin = `http://127.0.0.1:${address.port}`;
const browser = await chromium.launch({ headless: true });
try {
  const response = await fetch(`${origin}/books`);
  const html = await response.text();
  if (response.status !== 200) throw new Error(`Allowed SSR expected status 200, got ${response.status}`);
  const readableHtml = html.replace(/<!--.*?-->/gs, '');
  for (const fragment of ['Clicks: 0', 'name="title"', 'Kindred']) if (!readableHtml.includes(fragment)) throw new Error(`SSR HTML missing ${fragment}`);
  const deniedResponse = await fetch(`${origin}/books?deny=1`, { redirect: 'manual' });
  const deniedHtml = await deniedResponse.text();
  if (deniedResponse.status !== 302) throw new Error(`Denied SSR expected status 302, got ${deniedResponse.status}`);
  if (deniedResponse.headers.get('location') !== '/login') throw new Error(`Denied SSR expected Location /login, got ${deniedResponse.headers.get('location')}`);
  if (['Kindred', 'name="title"', 'Clicks: 0'].some(fragment => deniedHtml.includes(fragment))) throw new Error('Denied SSR body exposed protected book page markup');
  const page = await browser.newPage();
  await page.goto(`${origin}/books`);
  await page.getByRole('button', { name: 'Clicks: 0' }).click();
  await page.getByRole('button', { name: 'Clicks: 1' }).waitFor();
  await page.getByRole('button', { name: 'Save' }).click();
  if (await page.locator('input[name=title]').evaluate((input: HTMLInputElement) => input.validity.valid)) throw new Error('Empty required title passed native validation');
  await page.locator('input[name=title]').fill('Parable of the Sower');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByText('Saved Parable of the Sower').waitFor();
  await page.locator('ul li').filter({ hasText: 'Parable of the Sower' }).waitFor();
  await page.locator('input[name=title]').fill('Bad response');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByText('Invalid book response').waitFor();
  if (await page.locator('ul li').filter({ hasText: 'Bad response' }).count()) throw new Error('Invalid response entered the book list');
  const denied = await browser.newPage();
  await denied.route(/\/books\?deny=1$/, route => route.fulfill({ status: 200, contentType: 'text/html', body: html }));
  await denied.goto(`${origin}/books?deny=1`);
  await denied.getByRole('heading', { name: 'Sign in' }).waitFor();
  if (!denied.url().endsWith('/login')) throw new Error(`Denied route did not navigate to login: ${denied.url()}`);
  console.log(`Solid fixture PASS; SSR status=${response.status}; denied SSR=${deniedResponse.status} -> ${deniedResponse.headers.get('location')}; Chromium=${browser.version()}; router denial=Solid Router useNavigate client navigation to /login`);
} finally { await browser.close(); await vite.close(); }
