import { chromium } from 'playwright'

const port = 44000 + (process.pid % 1000)
const origin = `http://127.0.0.1:${port}`
const child = Bun.spawn(['bun', 'run', 'dev', '--', '--host', '127.0.0.1', '--port', String(port)], {
  cwd: import.meta.dir,
  stdout: 'pipe',
  stderr: 'pipe',
})
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined

try {
  let ready = false
  for (let attempt = 0; attempt < 150; attempt++) {
    if (child.exitCode !== null) throw new Error(`SvelteKit server exited early (${child.exitCode})`)
    try {
      const response = await fetch(`${origin}/books`)
      ready = response.status === 200
      if (ready) break
    } catch {}
    await Bun.sleep(100)
  }
  if (!ready) throw new Error('SvelteKit SSR server did not become ready')

  const ssr = await fetch(`${origin}/books`)
  if (ssr.status !== 200) throw new Error(`Allowed SvelteKit SSR expected status 200, got ${ssr.status}`)
  const html = await ssr.text()
  for (const expected of ['Clicks: 0', 'Book title', 'required', 'Kindred']) {
    if (!html.includes(expected)) throw new Error(`SSR markup did not contain ${JSON.stringify(expected)}`)
  }
  const denied = await fetch(`${origin}/books?deny=1`)
  const deniedHtml = await denied.text()
  if (denied.status !== 403 || !deniedHtml.includes('data-testid="denied"')) {
    throw new Error(`Expected SvelteKit load guard to return rendered 403; received ${denied.status}`)
  }
  if (['Kindred', 'name="title"', 'Clicks: 0'].some(fragment => deniedHtml.includes(fragment))) {
    throw new Error('Denied SvelteKit SSR body exposed protected book page markup')
  }

  browser = await chromium.launch({ headless: true })
  const page = await browser.newPage()
  page.setDefaultTimeout(5000)
  page.on('console', (message) => console.log(`browser console: ${message.type()} ${message.text()}`))
  page.on('pageerror', (error) => console.log(`browser error: ${error.message}`))
  page.on('requestfailed', (request) => console.log(`browser request failed: ${request.url()} ${request.failure()?.errorText}`))
  await page.route('**/api/books', async (route) => {
    const body = route.request().postDataJSON() as { title: string }
    if (body.title === 'Malformed') await route.fulfill({ json: { id: 'bad', title: body.title } })
    else await route.fulfill({ json: { id: 2, title: body.title } })
  })
  await page.goto(`${origin}/books`)
  await page.waitForLoadState('networkidle')
  await page.getByRole('button', { name: 'Clicks: 0' }).click()
  await page.getByRole('button', { name: 'Clicks: 1' }).waitFor()
  const title = page.getByRole('textbox', { name: 'Book title' })
  await page.getByRole('button', { name: 'Save' }).click()
  if (await title.evaluate((input: HTMLInputElement) => input.validity.valid)) throw new Error('Required form accepted an empty title')
  await title.fill('Earthsea')
  await page.getByRole('button', { name: 'Save' }).click()
  await page.getByText('Saved Earthsea').waitFor()
  await page.locator('li').filter({ hasText: 'Earthsea' }).waitFor()
  await title.fill('Malformed')
  await page.getByRole('button', { name: 'Save' }).click()
  await page.getByText('Could not save book').waitFor()
  if ((await page.locator('li').allTextContents()).includes('Malformed')) {
    throw new Error('Malformed response entered the book list')
  }
  await page.getByRole('link', { name: 'Try protected route' }).click()
  await page.getByTestId('denied').waitFor()
  if (!new URL(page.url()).searchParams.has('deny')) {
    throw new Error('SvelteKit client navigation did not render the guarded route error')
  }

  console.log(`PASS SvelteKit SSR + Chromium ${browser.version()} (Svelte 5.59.2, SvelteKit 3.4.1, Vite 8.4.1, Bun ${Bun.version})`)
} finally {
  await browser?.close()
  child.kill()
  await child.exited
}
