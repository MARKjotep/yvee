# XML sitemaps

`renderSitemap` from `yvee/server` produces XML for an explicit allowlist of concrete page paths. Pass the registered page routes so the helper can verify each listed path against the application's route table.

```ts
import { Page, route, Yvee } from "yvee";
import { renderSitemap } from "yvee/server";

@route("/")
class HomePage extends Page {}

@route("/articles/:slug")
class ArticlePage extends Page {}

const app = new Yvee({ base: "/journal" });
app.register(HomePage, ArticlePage);

const xml = renderSitemap({
  origin: "https://example.test",
  routes: app.listRoutes("page"),
  entries: [
    { pathname: "/journal/", lastmod: "2026-12-05" },
    { pathname: "/journal/articles/glasshouse", lastmod: new Date("2026-12-05T08:00:00Z") },
    { pathname: "/journal/articles/private-preview", index: false },
  ],
});
```

Parameterized routes need concrete values in `entries`; `listPaths()` uses placeholder parameter names and is not an index. Entries are the public URL allowlist. Paths must match a registered page route on the supplied HTTP(S) origin and cannot include a query, fragment, or traversal segment. Duplicate URLs with the same modification date collapse into one row; conflicting dates are rejected.

Supply `lastmod` on an entry only when its content modification time is known. The optional top-level `lastmod` is a fallback for entries without their own timestamp. Dates can be `YYYY-MM-DD` strings or valid `Date` values (serialized as UTC ISO timestamps). If neither value is known, `<lastmod>` is omitted.

The helper enforces the sitemap limits of 50,000 URLs, 50 MB (52,428,800 bytes) uncompressed XML, and fewer than 2,048 characters per URL. It returns XML only; the host application decides where and how to serve the sitemap.
