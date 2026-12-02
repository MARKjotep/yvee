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
    <button type="button" @click="count++">Clicks: {{ count }}</button>
    <form @submit.prevent="submitBook">
      <label>Book title <input v-model="title" name="title" required /></label>
      <button type="submit">Save</button>
    </form>
    <ul><li v-for="book in books" :key="book.id">{{ book.title }}</li></ul>
    <p role="status">{{ notice }}</p>
    <RouterLink to="/books?deny=1">Try protected route</RouterLink>
  </main>
</template>
