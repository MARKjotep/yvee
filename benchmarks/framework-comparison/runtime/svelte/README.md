# Svelte runtime fixture

Run `bun run verify` from this directory (or `bun --cwd benchmarks/framework-comparison/runtime/svelte run verify`). It launches a SvelteKit development server, checks its SSR response and denial status, then drives the hydrated page with Playwright Chromium. Versions come from the repository's pinned install and lockfile: Svelte 5.59.2, SvelteKit 3.4.1, Vite 8.4.1, and Playwright 1.65.2.

The route's server `load` checks a fixture `canRead` signal (`?deny=1`) and SvelteKit renders its framework error page with HTTP 403. Production authentication and `locals` population are intentionally outside this isolated example. The `/api/books` endpoint is intercepted by Playwright; the guard demonstrates UI/render denial only and does not authorize API mutations.
