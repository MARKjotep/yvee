# Vue and Svelte behavioral comparison

This compares Vue 3 and Svelte 5/SvelteKit with the Yvee reference case in `test/yvee/reference-examples.test.tsx`. Each source sketch covers a reactive counter, an ID-keyed book list, a required title form whose JSON response is runtime-validated, a denied `/books` route, and server-rendered HTML. The isolated [Vue](runtime/vue/) and [SvelteKit](runtime/svelte/) fixtures exercise equivalent observable behavior through SSR and Chromium; the sketches are not verbatim app files.

## Evidence and setup

| Framework | Locally pinned component/compiler package | Router and server rendering needed for this comparison | Source evidence |
| --- | --- | --- | --- |
| Vue | `vue@3.5.46`, `vue-router@5.6.1` | Vue Router handles client navigation; the fixture's Bun/Vite host owns the request status and Vue SSR response. | [Vue reactivity](https://vuejs.org/guide/essentials/reactivity-fundamentals.html), [list rendering](https://vuejs.org/guide/essentials/list.html), [form bindings](https://vuejs.org/guide/essentials/forms.html), [Vue Router guards](https://router.vuejs.org/guide/advanced/navigation-guards.html), [Vue SSR](https://vuejs.org/guide/scaling-up/ssr.html) |
| Svelte 5 / SvelteKit | `svelte@5.59.2`, `@sveltejs/kit@3.4.1` | SvelteKit supplies file-based routes, server `load`, HTTP error responses, and integrated SSR in its Vite development server. | [Svelte state](https://svelte.dev/docs/svelte/%24state), [keyed each blocks](https://svelte.dev/docs/svelte/each), [form actions](https://svelte.dev/docs/kit/form-actions), [server hooks](https://svelte.dev/docs/kit/hooks), [page options and SSR](https://svelte.dev/docs/kit/page-options) |

These exact versions resolve from development-only dependencies in [`package.json`](../../package.json) and [`bun.lock`](../../bun.lock); they are not Yvee runtime dependencies. The fixtures use Vite `8.4.1`, the Vue SFC plugin `6.1.1`, Svelte Vite plugin `7.3.2`, and Playwright `1.65.2`.

Both sketches use TypeScript and infer the `ref`/`$state` values from their explicit `Book` and initial values; `isBook` narrows parsed JSON from `unknown` before it is appended. The runnable Vue fixture uses an SFC build plus a Vite SSR request host, while the Svelte fixture uses SvelteKit's integrated route/build/server path. In either allowed `/books` page, the browser sees a `Clicks: 0` button, a required “Book title” input, the “Kindred” row, and an empty notice. Clicking increments the counter; submitting a valid title appends the validated response row and shows `Saved <title>`. Both direct denied SSR requests return HTTP 403.

## Vue 3

The following is the relevant body of a Vue single-file component. `ref` provides reactive state; `:key="book.id"` preserves row identity through list changes; `required` gives the title input native constraint validation; and the response guard checks the server payload before it enters the list. The `fetch` call deliberately targets the same conceptual `/api/books` JSON endpoint as the Yvee baseline.

```vue
<script setup lang="ts">
import { ref } from 'vue'

type Book = { id: number; title: string }
const isBook = (value: unknown): value is Book =>
  typeof value === 'object' && value !== null &&
  'id' in value && typeof value.id === 'number' &&
  'title' in value && typeof value.title === 'string'

const count = ref(0)
const books = ref<Book[]>([{ id: 1, title: 'Kindred' }])
const notice = ref('')
const title = ref('')

async function submitBook() {
  const response = await fetch('/api/books', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: title.value.trim() }),
  })
  const value: unknown = await response.json()
  if (!response.ok || !isBook(value)) {
    notice.value = 'Could not save book'
    return
  }
  books.value = [...books.value, value]
  notice.value = `Saved ${value.title}`
  title.value = ''
}
</script>

<template>
  <main>
    <button @click="count++">Clicks: {{ count }}</button>
    <form @submit.prevent="submitBook">
      <label>Book title <input v-model="title" name="title" required /></label>
      <button type="submit">Save</button>
    </form>
    <ul><li v-for="book in books" :key="book.id">{{ book.title }}</li></ul>
    <p>{{ notice }}</p>
  </main>
</template>
```

For client-side route navigation, Vue Router can redirect a denied navigation from a global `beforeEach` guard:

```ts
router.beforeEach((to) => {
  if (to.path === '/books' && !canRead()) return { path: '/login', replace: true }
})
```

That guard alone does not define the initial HTTP response status. The Vue fixture separately checks the denied request in its SSR host, which sends a rendered 403; for the allowed page it creates a fresh Vue app/router for the request and renders the matched route with `renderToString`. Vue's SSR guide calls out per-request app/router/store creation and hydration setup. The host remains application-owned.

## Svelte 5 with SvelteKit

This `+page.svelte` sketch uses Svelte 5 runes and event attributes. The keyed `{#each}` block uses the stable book ID. The browser's `required` constraint prevents an empty title submission; the response guard checks the JSON shape before adding it to the list.

```svelte
<script lang="ts">
  type Book = { id: number; title: string };
  const isBook = (value: unknown): value is Book =>
    typeof value === 'object' && value !== null &&
    'id' in value && typeof value.id === 'number' &&
    'title' in value && typeof value.title === 'string';

  let count = $state(0);
  let books = $state<Book[]>([{ id: 1, title: 'Kindred' }]);
  let notice = $state('');
  let title = $state('');

  async function submitBook(event: SubmitEvent) {
    event.preventDefault();
    const response = await fetch('/api/books', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ title: title.trim() }),
    });
    const value: unknown = await response.json();
    if (!response.ok || !isBook(value)) {
      notice = 'Could not save book';
      return;
    }
    books = [...books, value];
    notice = `Saved ${value.title}`;
    title = '';
  }
</script>

<main>
  <button onclick={() => count++}>Clicks: {count}</button>
  <form onsubmit={submitBook}>
    <label>Book title <input bind:value={title} name="title" required /></label>
    <button type="submit">Save</button>
  </form>
  <ul>{#each books as book (book.id)}<li>{book.title}</li>{/each}</ul>
  <p>{notice}</p>
</main>
```

The route-level server load can deny access before the page is rendered:

```ts
// src/routes/books/+page.server.ts
import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
  if (!locals.canRead) error(403, 'Forbidden');
};
```

`locals.canRead` is illustrative; the application's `hooks.server.ts` or authentication integration must populate it from trusted request/session data. SvelteKit's page server load and error handling supply the HTTP 403 and its default SSR page response. The page is SSR-rendered by default unless route configuration opts out. Form validation here mirrors the baseline's required input and response-shape validation; the API must also validate submitted input server-side. A SvelteKit form action with `fail(...)` and optional `use:enhance` is the idiomatic alternative when submission should be handled as a route action rather than calling the shared JSON endpoint.

## Outcome mapping and limits

| Shared outcome | Vue | Svelte/SvelteKit |
| --- | --- | --- |
| Counter starts at 0, click increments | `ref(0)` and `@click` | `$state(0)` and `onclick` |
| List displays Kindred and appended Earthsea; IDs own rows | `v-for` with `:key="book.id"` | keyed `{#each ... (book.id)}` |
| Required title, submit JSON, validate response, show notice | native `required`, prevented submit, `isBook` guard | native `required`, `onsubmit`, `isBook` guard |
| Denied `/books` access | Vue Router redirects client navigation to `/login`; SSR host returns HTTP 403 before rendering | `+page.server.ts` calls `error(403, ...)`; SvelteKit handles the request response |
| Server-rendered page | `createSSRApp` + `vue/server-renderer` `renderToString`, with per-request host integration | SvelteKit default page SSR, with per-request `locals` from server hooks/auth |

These examples compare outcomes and API responsibilities, not code size, runtime speed, or production readiness. They do not establish identical routing semantics: Vue Router is a client router and the host must separately return HTTP 403 for a denied SSR request, while SvelteKit's route `load` handles the 403 response and its framework error view. The fixtures use Playwright Chromium `159.0.8154.6` and Bun `1.4.5`; both SSR/Chromium verification commands pass. See [T663](../../.ai/archive/yvee-0.2.0-roadmap/reports/T663.md) and the runnable fixture directories for observed results.
