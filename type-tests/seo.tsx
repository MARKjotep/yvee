import { Page, Seo, Yvee, route } from "yvee";
import { Seo as BrowserSeo } from "yvee/browser";
import { Seo as ServerSeo } from "yvee/server";

const app = new Yvee();
app.head({ title: "Site title", seo: Seo({ title: "SEO title", image: "https://example.test/fallback.png" }) });

@route("/articles/:slug")
class ArticlePage extends Page<{ title: string; url: string }> {
  override head() {
    return <Seo title={this.data.title} canonical={this.data.url} index={false} />;
  }
}

app.register(ArticlePage);
const browserSeo = <BrowserSeo title="Browser import" />;
const serverSeo = ServerSeo({ description: "Server import" });
const jsxSeo = <Seo title="Article title" canonical="https://example.test/articles/one" index={false} />;
const structuredSeo = <Seo precedence="mirror" imageMetadata={{ width: 1200, height: 630, type: "image/png", alt: "Article" }} type="article" locale="en_US" twitterSite="@yvee" twitterCreator="@author" themeColor={{ default: "#abc", dark: "#123456" }} alternates={[{ hreflang: "en-US", href: "https://example.test/en" }, { hreflang: "x-default", href: "https://example.test/" }]} />;
void browserSeo;
void serverSeo;
void jsxSeo;
void structuredSeo;
