import { describe, expect, it } from "bun:test";
import { Page, route, Seo, Yvee } from "../../src/yvee";

type Data = { article?: { slug: string; title: string; summary: string; url: string; image?: string } };

@route("/articles/:slug")
class ArticlePage extends Page<Data> {
  override async fetch({ params, data }: { params: Record<string, string | undefined>; data: Data }) {
    const article = data.article;
    if (!article || article.slug !== params.slug) throw new Error("article seed missing");
    return { article };
  }

  override body() { return <main>article</main>; }

  override head() {
    const article = this.data.article!;
    return <><Seo title={article.title} description={article.summary} canonical={article.url} {...(article.image === undefined ? {} : { image: article.image })} index={false}/><link rel="stylesheet" href="/article.css"/></>;
  }
}

@route("/ordinary-title")
class OrdinaryTitlePage extends Page {
  override body() { return "ordinary"; }
  override head() { return <><title>Reactive title</title><Seo title="Managed title" canonical="https://example.test/ordinary-title"/></>; }
}

@route("/ordinary-layer")
class OrdinaryLayerPage extends Page {
  override body() { return "ordinary"; }
  override head() {
    return <><title>Reactive route title</title><meta name="description" content="Reactive route description"/><Seo title="Ignored route SEO title" description="Ignored route SEO description" canonical="https://example.test/ordinary-layer"/></>;
  }
}

@route("/ordinary-title-pair")
class OrdinaryTitlePairPage extends Page {
  override body() { return "ordinary"; }
  override head() { return <><title>Route title wins</title><Seo canonical="https://example.test/ordinary-title-pair"/></>; }
}

@route("/ordinary-description-pair")
class OrdinaryDescriptionPairPage extends Page {
  override body() { return "ordinary"; }
  override head() { return <><meta name="description" content="Route description wins"/></>; }
}

describe("experimental Seo", () => {
  it("resolves concurrent route metadata, inherits defaults, escapes text, and keeps status", async () => {
    const app = new Yvee<Data>({ history: false });
    app.head({ seo: Seo({ image: "https://example.test/fallback.png" }) });
    app.register(ArticlePage);
    const render = app.server();
    const [first, second, missing] = await Promise.all([
      render.withStatus({ url: "/articles/one", data: { article: { slug: "one", title: "A < B", summary: '"summary" & more', url: "https://example.test/articles/one" } } }),
      render.withStatus({ url: "/articles/two", data: { article: { slug: "two", title: "Two", summary: "second", url: "https://example.test/articles/two", image: "https://example.test/two.png" } } }),
      render.withStatus({ url: "/missing" }),
    ]);

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(missing.status).toBe(404);
    expect(first.html.match(/<title\b/g)).toHaveLength(1);
    expect(first.html).toContain("A &lt; B");
    expect(first.html).toContain('content="&quot;summary&quot; &amp; more"');
    expect(first.html).toContain('rel="canonical" href="https://example.test/articles/one"');
    expect(first.html).toContain('property="og:url" content="https://example.test/articles/one"');
    expect(first.html).toContain('property="og:image" content="https://example.test/fallback.png"');
    expect(first.html).toContain('name="robots" content="noindex"');
    expect(second.html).toContain('property="og:image" content="https://example.test/two.png"');
    for (const html of [first.html, second.html]) {
      expect(html.match(/<title\b/g)).toHaveLength(1);
      expect(html.match(/name="description"/g)).toHaveLength(1);
      expect(html.match(/rel="canonical"/g)).toHaveLength(1);
    }
  });

  it("validates canonical and image URLs and omits undefined fields", () => {
    expect(() => Seo({ canonical: "/relative" })).toThrow("absolute HTTP(S)");
    expect(() => Seo({ image: "https://user:pass@example.test/img.png" })).toThrow("without credentials");
    expect(Seo({ title: "ok" })).toBeDefined();
  });

  it("lets route SEO override defaults while explicit app titles keep precedence", async () => {
    const app = new Yvee<Data>({ history: false });
    app.head({ title: "Site title", description: "Site description", seo: Seo({ title: "Default SEO", description: "Default SEO description" }) });
    app.register(ArticlePage);
    const html = await app.renderHTML("/articles/one", { data: { article: { slug: "one", title: "Route SEO", summary: "Route summary", url: "https://example.test/one" } } });
    expect(html).toContain("<title data-yv=\"root\">Route SEO</title>");
    expect(html).toContain('name="description" content="Route summary"');

    const explicit = new Yvee({ history: false });
    explicit.head({ title: "Explicit", seo: Seo({ title: "Ignored for HTML" }) });
    expect(await explicit.renderHTML("/")).toContain("<title data-yv=\"root\">Explicit</title>");

    const ordinary = new Yvee({ history: false });
    ordinary.register(OrdinaryTitlePage);
    const ordinaryHTML = await ordinary.renderHTML("/ordinary-title");
    expect(ordinaryHTML).toContain("Reactive title");
    expect(ordinaryHTML).not.toContain(">Managed title</title>");
    expect(ordinaryHTML.match(/<title\b/g)).toHaveLength(1);
  });

  it("lets route Seo replace default ordinary JSX metadata", async () => {
    const app = new Yvee<Data>({ history: false });
    app.head({ elements: [await <title>Default title</title>, await <meta name="description" content="Default description"/>] });
    app.register(ArticlePage);
    const html = await app.renderHTML("/articles/one", { data: { article: { slug: "one", title: "Route SEO", summary: "Route summary", url: "https://example.test/one" } } });
    expect(html).toContain("<title data-yv=\"root\">Route SEO</title>");
    expect(html).toContain('name="description" content="Route summary"');
    expect(html).not.toContain("Default title");
    expect(html).not.toContain("Default description");
  });

  it("keeps same-layer ordinary JSX title and description ahead of Seo", async () => {
    const app = new Yvee({ history: false });
    app.register(OrdinaryLayerPage);
    const html = await app.renderHTML("/ordinary-layer");
    expect(html).toContain("Reactive route title");
    expect(html).toContain('name="description" content="Reactive route description"');
    expect(html).not.toContain("Ignored route SEO");
    expect(html.match(/<title\b/g)).toHaveLength(1);
    expect(html.match(/name="description"/g)).toHaveLength(1);
  });

  it("lets route ordinary description replace inherited Seo and emits matching Open Graph text", async () => {
    const app = new Yvee({ history: false });
    app.head({ seo: Seo({ description: "Default SEO description" }) });
    app.register(OrdinaryDescriptionPairPage);
    const html = await app.renderHTML("/ordinary-description-pair");
    expect(html).toContain('name="description" content="Route description wins"');
    expect(html).toContain('property="og:description" content="Route description wins"');
    expect(html).not.toContain("Default SEO description");
    expect(html.match(/name="description"/g)).toHaveLength(1);
  });

  it("keeps only the route ordinary title when defaults and route both provide one", async () => {
    const app = new Yvee({ history: false });
    app.head({ elements: [await <title>Default title loses</title>] });
    app.register(OrdinaryTitlePairPage);
    const html = await app.renderHTML("/ordinary-title-pair");
    expect(html).toContain("Route title wins");
    expect(html).not.toContain("Default title loses");
    expect(html.match(/<title\b/g)).toHaveLength(1);
    expect(html).toContain('rel="canonical" href="https://example.test/ordinary-title-pair"');
  });

  it("lets route ordinary description replace default ordinary description", async () => {
    const app = new Yvee({ history: false });
    app.head({ elements: [await <meta name="description" content="Default description loses"/>] });
    app.register(OrdinaryDescriptionPairPage);
    const html = await app.renderHTML("/ordinary-description-pair");
    expect(html).toContain('name="description" content="Route description wins"');
    expect(html).not.toContain("Default description loses");
    expect(html.match(/name="description"/g)).toHaveLength(1);
  });
});
