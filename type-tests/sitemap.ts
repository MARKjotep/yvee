import { renderSitemap, type SitemapEntry, type SitemapOptions } from "yvee/server";
import { Page, route, Yvee } from "yvee";

@route("/articles/:slug")
class ArticlePage extends Page {}

const app = new Yvee({ base: "/journal" });
app.register(ArticlePage);

const entries: SitemapEntry[] = [
  { pathname: "/journal/articles/glasshouse", lastmod: new Date("2026-12-05T00:00:00Z") },
  { pathname: "/journal/articles/blue-hour", lastmod: "2026-12-05" },
  { pathname: "/journal/articles/private", index: false },
];
const options: SitemapOptions = {
  origin: "https://example.test",
  routes: app.listRoutes("page"),
  entries,
  lastmod: "2026-12-05",
};
const xml: string = renderSitemap(options);
void xml;
