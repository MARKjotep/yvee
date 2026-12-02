import { createServer as createHttpServer } from 'node:http'
import { createServer as createViteServer } from 'vite'
import { renderToString } from 'vue/server-renderer'

const vite = await createViteServer({
  configFile: new URL('../vite.config.ts', import.meta.url).pathname,
  server: { middlewareMode: true },
  appType: 'custom',
})

const server = createHttpServer(async (request, response) => {
  try {
    const url = request.url ?? '/'
    if (url.startsWith('/api/books')) {
      response.writeHead(404).end('Not found')
      return
    }
    if (url.startsWith('/books') && new URL(url, 'http://fixture.local').searchParams.has('deny')) {
      response.writeHead(403, { 'content-type': 'text/html; charset=utf-8' })
      response.end('<!doctype html><main data-testid="denied"><h1>Forbidden</h1><p>Sign in required</p></main>')
      return
    }
    if (url === '/' || url.startsWith('/books')) {
      const { makeApp } = await vite.ssrLoadModule('/src/app.ts')
      const { app, router } = makeApp(url, true)
      await router.push(url)
      await router.isReady()
      const markup = await renderToString(app)
      const template = await vite.transformIndexHtml(url, (await Bun.file(new URL('../index.html', import.meta.url).pathname).text()).replace('<!--ssr-outlet-->', markup))
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(template)
      return
    }
    vite.middlewares(request, response, () => response.writeHead(404).end('Not found'))
  } catch (error) {
    vite.ssrFixStacktrace(error as Error)
    response.writeHead(500, { 'content-type': 'text/plain' }).end(String(error))
  }
})

const port = Number(process.env.PORT ?? 4181)
server.listen(port, '127.0.0.1', () => console.log(`Vue fixture listening on http://127.0.0.1:${port}`))
const close = async () => {
  server.close()
  await vite.close()
}
process.on('SIGINT', () => void close())
process.on('SIGTERM', () => void close())
