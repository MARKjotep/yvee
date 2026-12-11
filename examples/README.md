# Yvee examples

Runnable examples live in grouped directories so each sample has its own
source, setup notes, and typecheck context.

- [Bun reference app](./yvee-bun/README.md) — SSR, client navigation, metadata,
  a public SEO route, static assets, and room chat hosted by Rossa.
- [Authentication guards](./auth/README.md) — app-owned identity and guarded
  rendering.
- [Account storage](./account-storage/index.ts) — account-key namespacing for
  browser storage.
- [Forms](./forms/index.tsx) — a validated request form.
- [Reference app](./reference/index.tsx) — composed routing, state, and SSR
  examples.
- [SEO example](./seo/README.md) — experimental article, product, and collection
  metadata with route-specific canonicals, Open Graph, and indexing rules.
- [Site analytics](./site-analytics/README.md) — explicit opt-in page-view
  delivery to a same-origin collector, plus app-owned signup and cart events.

The Bun and SEO example servers use the Yvee CLI's shared Bun browser preset
for browser bundles. Build settings belong to each app; Rossa serves the
generated files and handles HTTP requests.
