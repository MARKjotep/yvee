# Vue runtime fixture

Run `bun run verify` from this directory (or the repository-level `bun --cwd benchmarks/framework-comparison/runtime/vue run verify`). It starts a local Bun HTTP host with Vite's Vue SFC middleware and SSR module loader, checks the rendered response, then drives the app with Playwright Chromium. Versions come from the repository's pinned install and lockfile: Vue 3.5.46, Vue Router 5.6.1, Vite 8.4.1, and Playwright 1.65.2.

Vue Router owns client navigation and redirects a denied client navigation to a small sign-in view. The request host separately applies the same `canRead` decision for `/books?deny=1` and returns a rendered HTTP 403 before rendering the protected page. This host is fixture scaffolding, not a reusable Vue SSR adapter. The `/api/books` endpoint is intentionally intercepted by Playwright; the route guard demonstrates UI/render denial only and does not authorize API mutations.
