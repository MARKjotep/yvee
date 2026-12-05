// @docs-example source=docs/sitemap.md fence=1 part=main
// @docs-example-body-start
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
// @docs-example-body-end

export {};
