<script lang="ts">
  import { page } from '$app/state'
</script>

<main data-testid="denied"><h1>{page.status === 403 ? 'Forbidden' : 'Request failed'}</h1><p>{page.error?.message}</p></main>
