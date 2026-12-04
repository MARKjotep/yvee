<script lang="ts">
  type Book = { id: number; title: string }
  const isBook = (value: unknown): value is Book =>
    typeof value === 'object' && value !== null &&
    'id' in value && typeof value.id === 'number' &&
    'title' in value && typeof value.title === 'string'

  let count = $state(0)
  let books = $state<Book[]>([{ id: 1, title: 'Kindred' }])
  let notice = $state('')
  let title = $state('')

  async function submitBook(event: SubmitEvent) {
    event.preventDefault()
    const response = await fetch('/api/books', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ title: title.trim() }),
    })
    const value: unknown = await response.json()
    if (!response.ok || !isBook(value)) {
      notice = 'Could not save book'
      return
    }
    books = [...books, value]
    notice = `Saved ${value.title}`
    title = ''
  }
</script>

<svelte:head><title>Books</title></svelte:head>
<main>
  <button type="button" onclick={() => count++}>Clicks: {count}</button>
  <form onsubmit={submitBook}>
    <label>Book title <input bind:value={title} name="title" required /></label>
    <button type="submit">Save</button>
  </form>
  <ul>{#each books as book (book.id)}<li>{book.title}</li>{/each}</ul>
  <p role="status">{notice}</p>
  <a href="/books?deny=1">Try protected route</a>
</main>
