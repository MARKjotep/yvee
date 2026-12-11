# Route-specific SEO with Yvee

This runnable example shows the experimental `Seo` API on server-rendered
articles, product pages, and a guide collection. It demonstrates per-record
metadata, stable canonicals, social images, and indexing directives.

## Run it

Set the public HTTPS origin your deployment will use, then run the server from
the repository root:

```sh
YVEE_PUBLIC_ORIGIN=https://www.example.com bun run examples/seo/server.ts
```

Open `http://127.0.0.1:3872/` and select either article. The server builds the
browser entry with the Yvee CLI's shared Bun browser preset on startup and
serves it with Rossa. The preset selects a browser target, split ESM output, the Yvee automatic
JSX runtime, source-entry resolution, and the app's base-path/origin defines.
Set `YVEE_SEO_PORT` to use a different local port. Set
`YVEE_SEO_BASE_PATH=/journal` when the app is mounted under a path prefix; Yvee
routes and generated canonicals then include that prefix.

`YVEE_PUBLIC_ORIGIN` is required and must be an HTTPS origin such as
`https://www.example.com`, with no credentials, path, query, or fragment. The
configured origin is the canonical authority. The app never uses the request
`Host`, the current URL's query string, or its fragment to construct canonical
or Open Graph URLs. Point the origin at the deployed public site, not the local
Rossa address.

## Data and metadata flow

`data.ts` owns two serializable public article records. The article route's `fetch()`
looks up the slug before `head()` runs. The article page builds an absolute
canonical from the configured origin, normalized base path, and the article's
public slug, then passes its fields to `<Seo />`. The same route pattern handles
both records.

`create-app.tsx` sets app-level defaults with `app.head({ title, seo })`. The
app-level `Seo` call supplies a fallback description and social image. A route
replaces each value it supplies and inherits omitted values: the winter article
omits `coverImage`, so it inherits the app's social image. The explicit
`title` field in that `app.head()` call takes precedence over the `Seo` title in
the same defaults layer. Ordinary page `<title>` or description tags remain
available when their text should be controlled through the existing head API.

The page metadata is generated from app-owned article data, not from headers.
The Rossa host passes the original request URL and abort signal to Yvee's
status-aware renderer, then preserves the returned HTTP status and HTML content
type.

## Additional route examples

- `/products/seed-kit` (`routes/product.tsx`) builds metadata from a public
  product record. Its canonical and social image use the configured origin
  and app base path; unknown products return 404.
- `/guides` (`routes/guides.tsx`) demonstrates an indexable collection with a
  stable canonical. Query parameters are intentionally excluded so filters
  and campaign tags do not create duplicate index URLs.

The home page links to both routes. They use the same app and server as the
article examples, so no extra service or dependency is needed.

## Indexing and errors

`index: true` emits `robots=index,follow`; `index: false` emits `robots=noindex`.
The glasshouse article is indexable. The winter article is intentionally marked
`noindex` as a small example of excluding a page from search results; remove or
change that flag for content meant to be indexed. No robots tag is emitted when
`index` is omitted.

When a slug is not in the public content table, `fetch()` throws a 404 response.
The Yvee 404 page supplies a noindex directive, and the host keeps the 404 HTTP
status. Invalid canonical or image URLs are rejected by `Seo`; values must be
absolute HTTP(S) URLs without credentials. This example uses HTTPS for its
configured public origin.

`Seo` is experimental in the current Yvee release. Review the generated
canonical, title, description, Open Graph, and robots tags for your own public
records and deployment origin before shipping them.

Oven `0.0.5` emits the browser entry as `index.js` and reports build failures
through its success callback/log output instead of returning Bun's build
result. This example checks the callback before importing the generated entry.
