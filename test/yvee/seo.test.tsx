import { describe, expect, it } from "bun:test";
import { Page, route, Seo, Yvee } from "../../src/yvee";
import { State } from "../../src/core/state/stateful.core";
import { DOM } from "../../src/dom/render/node.dom";
import { resolveHeadSeo } from "../../src/yvee/rendering/head/seo";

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

@route("/managed-precedence")
class ManagedPrecedencePage extends Page {
  override body() { return "managed"; }
  override head() { return <><title>Ordinary title</title><Seo precedence="managed" title="Managed title" description="Managed description" /></>; }
}

@route("/reactive-ordinary")
class ReactiveOrdinaryPage extends Page {
  override body() { return "reactive"; }
  override head() {
    const title = State("Reactive state title");
    const description = State("Reactive state description");
    return <><title>{title}</title><meta name="description" content={description}/><Seo canonical="https://example.test/reactive" /></>;
  }
}

function precedencePage(mode: "page" | "managed" | "mirror") {
  return class extends Page {
    override body() { return mode; }
    override head() {
      return <><title>Route ordinary title</title><meta name="description" content="Route ordinary description"/><meta property="og:title" content="Manual OG title"/><meta property="og:description" content="Manual OG description"/><Seo precedence={mode} title="Route managed title" description="Route managed description" /></>;
    }
  };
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

  it("inherits the app creator and lets a route override it", async () => {
    class InheritedCreatorPage extends Page {
      override body() { return "inherited"; }
      override head() { return <Seo twitterSite="@route_site" />; }
    }
    class OverrideCreatorPage extends Page {
      override body() { return "override"; }
      override head() { return <Seo twitterCreator="@route_author" />; }
    }
    route("/creator-inherited")(InheritedCreatorPage);
    route("/creator-override")(OverrideCreatorPage);
    const app = new Yvee({ history: false });
    app.head({ seo: Seo({ twitterCreator: "@app_author", twitterSite: "@app_site" }) });
    app.register(InheritedCreatorPage, OverrideCreatorPage);
    const inherited = await app.renderHTML("/creator-inherited");
    const override = await app.renderHTML("/creator-override");
    expect(inherited).toContain('name="twitter:creator" content="@app_author"');
    expect(inherited).toContain('name="twitter:site" content="@route_site"');
    expect(override).toContain('name="twitter:creator" content="@route_author"');
    expect(override).toContain('name="twitter:site" content="@app_site"');
    for (const html of [inherited, override]) expect(html.match(/name="twitter:creator"/g)).toHaveLength(1);
  });

  it("validates canonical and image URLs and omits undefined fields", () => {
    expect(() => Seo({ canonical: "/relative" })).toThrow("absolute HTTP(S)");
    expect(() => Seo({ image: "https://user:pass@example.test/img.png" })).toThrow("without credentials");
    expect(Seo({ title: "ok" })).toBeDefined();
  });

  it("validates structured SEO fields and emits page metadata", async () => {
    expect(() => Seo({ index: "false" as unknown as boolean })).toThrow("Seo index");
    expect(() => Seo({ title: "" })).toThrow("Seo title");
    expect(() => Seo({ alternates: [{ hreflang: "en", href: "/relative" }] })).toThrow("Seo alternates.href");
    expect(() => Seo({ alternates: [{ hreflang: "invalid_tag", href: "https://example.test/invalid" }] })).toThrow("valid language tag");
    const app = new Yvee({ history: false });
    app.head({ seo: Seo({ image: "https://example.test/default.png", imageMetadata: { width: 800, height: 400, alt: "Default" }, themeColor: { light: "#fff", dark: "#000" }, alternates: [{ hreflang: "en-US", href: "https://example.test/en" }] }) });
    app.register(ArticlePage);
    const html = await app.renderHTML("/articles/one", { data: { article: { slug: "one", title: "One", summary: "Summary", url: "https://example.test/one", image: "https://example.test/one.png" } } });
    expect(html).toContain('name="twitter:image" content="https://example.test/one.png"');
    expect(html).not.toContain('property="og:image:width"');
    expect(html).toContain('media="(prefers-color-scheme: light)"');
    expect(html).toContain('hreflang="en-US" href="https://example.test/en"');
  });

  it("renders string theme colors and merges their default slot with inherited variants", async () => {
    class StringColorPage extends Page {
      override body() { return "color"; }
      override head() { return <Seo themeColor="#123456" />; }
    }
    class InheritedColorPage extends Page {
      override body() { return "inherited"; }
    }
    route("/string-color")(StringColorPage);
    route("/inherited-color")(InheritedColorPage);
    const app = new Yvee({ history: false });
    app.head({ seo: Seo({ themeColor: { default: "#abcdef", light: "#fff", dark: "#000" } }) });
    app.register(StringColorPage, InheritedColorPage);
    const override = await app.server().withStatus({ url: "/string-color" });
    const inherited = await app.server().withStatus({ url: "/inherited-color" });
    for (const result of [override, inherited]) {
      expect(result.status).toBe(200);
      expect(result.html.match(/name="theme-color"/g)).toHaveLength(3);
      expect(result.html).toContain('media="(prefers-color-scheme: light)" content="#fff"');
      expect(result.html).toContain('media="(prefers-color-scheme: dark)" content="#000"');
    }
    expect(override.html).toContain('name="theme-color" content="#123456"');
    expect(override.html).not.toContain('content="#abcdef"');
    expect(inherited.html).toContain('name="theme-color" content="#abcdef"');

    const configured = new Yvee({ history: false });
    configured.head({ seo: Seo({ themeColor: "#123456" }) });
    configured.register(InheritedColorPage);
    const result = await configured.server().withStatus({ url: "/inherited-color" });
    expect(result.status).toBe(200);
    expect(result.html.match(/name="theme-color"/g)).toHaveLength(1);
    expect(result.html).toContain('name="theme-color" content="#123456"');
    expect(() => Seo({ themeColor: "invalid" })).toThrow("Seo themeColor");
  });

  it("mirrors a reactive ordinary title into OG metadata and lets managed mode own the visible title", async () => {
    const app = new Yvee({ history: false });
    app.register(ReactiveOrdinaryPage);
    const ordinaryHtml = await app.renderHTML("/reactive-ordinary");
    expect(ordinaryHtml).toContain('property="og:title" content="Reactive state title"');
    expect(ordinaryHtml).toContain('property="og:description" content="Reactive state description"');

    const managed = new Yvee({ history: false });
    managed.register(ManagedPrecedencePage);
    const managedHtml = await managed.renderHTML("/managed-precedence");
    expect(managedHtml).toContain("<title data-yv=\"root\">Managed title</title>");
    expect(managedHtml).not.toContain("Ordinary title");
    expect(managedHtml).toContain('property="og:title" content="Managed title"');
  });

  it("implements page, managed and mirror text precedence across app and route layers", async () => {
    const expected = {
      page: { title: "Route ordinary title", description: "Route ordinary description", ogTitle: "Manual OG title", ogDescription: "Manual OG description" },
      managed: { title: "Route managed title", description: "Route managed description", ogTitle: "Route managed title", ogDescription: "Route managed description" },
      mirror: { title: "Route ordinary title", description: "Route ordinary description", ogTitle: "Route ordinary title", ogDescription: "Route ordinary description" },
    } as const;
    for (const mode of ["page", "managed", "mirror"] as const) {
      const app = new Yvee({ history: false });
      app.head({ seo: Seo({ title: "App managed title", description: "App managed description" }) });
      const PageForMode = precedencePage(mode);
      route(`/mode-${mode}`)(PageForMode);
      app.register(PageForMode);
      const html = await app.renderHTML(`/mode-${mode}`);
      expect(html).toContain(`<title data-yv="root">${expected[mode].title}</title>`);
      expect(html).toContain(`name="description" content="${expected[mode].description}"`);
      if (expected[mode].ogTitle) expect(html).toContain(`property="og:title" content="${expected[mode].ogTitle}"`);
      expect(html).toContain(`property="og:description" content="${expected[mode].ogDescription}"`);
      if (mode === "page") expect(html).not.toContain('property="og:description" content="Route managed description"');
      expect(html.match(/<title\b/g)).toHaveLength(1);
      expect(html.match(/name="description"/g)).toHaveLength(1);
    }
  });

  it("validates hand-built markers and deduplicates configured tag identities", async () => {
    await expect(resolveHeadSeo({ seo: { title: "not DOM" } as never })).rejects.toThrow("seo[0]");
    await expect(resolveHeadSeo({ seo: new DOM("div", {}, []) })).rejects.toThrow("seo[0]");
    await expect(resolveHeadSeo({ seo: new DOM("yv-seo", { "data-index": "false" }, []) })).rejects.toThrow("Seo index");
    expect(() => Seo({ twitterCreator: "invalid" })).toThrow("Seo twitterCreator");
    await expect(resolveHeadSeo({ seo: new DOM("yv-seo", { "data-twitterCreator": "bad handle" }, []) })).rejects.toThrow("Seo twitterCreator");
    await expect(resolveHeadSeo({ seo: new DOM("yv-seo", { "data-imageMetadata": "{bad" }, []) })).rejects.toThrow("Seo imageMetadata");

    const config = await resolveHeadSeo({
      seo: Seo({ image: "https://example.test/card.png", imageMetadata: { width: 1200, alt: "Card" }, type: "article", locale: "en_US", twitterSite: "@yvee", twitterCreator: "@author", themeColor: { light: "#fff" }, alternates: [{ hreflang: "en-US", href: "https://example.test/en" }] }),
      meta: [
        { property: "og:image", content: "stale" }, { name: "twitter:image", content: "stale" },
        { property: "og:image:width", content: "1" }, { property: "og:type", content: "website" },
        { property: "og:locale", content: "fr_FR" }, { name: "twitter:site", content: "@stale" },
        { name: "theme-color", media: "(prefers-color-scheme: light)", content: "#000" },
        { name: "twitter:creator", content: "@stale" }, { name: "twitter:label1", content: "keep" },
        { name: "unrelated", content: "keep" },
      ],
      link: [{ rel: "alternate", hreflang: "EN-us", href: "https://stale.test" }, { rel: "alternate", hreflang: "fr", href: "https://example.test/fr" }],
      elements: [new DOM("meta", { property: "OG:IMAGE", content: "stale JSX" }, []), new DOM("link", { rel: "alternate", hreflang: "en-US", href: "https://stale.test/jsx" }, [])],
    });
    const visible = (config.elements ?? []).filter(item => item instanceof DOM);
    expect((config.meta ?? []).map(item => item.name)).toEqual(["twitter:label1", "unrelated"]);
    expect(config.link).toEqual([{ rel: "alternate", hreflang: "fr", href: "https://example.test/fr" }]);
    expect(visible.filter(item => item.tag === "meta" && (item.attr as Record<string, unknown>).property === "og:image")).toHaveLength(1);
    expect(visible.filter(item => item.tag === "meta" && (item.attr as Record<string, unknown>).name === "twitter:creator").map(item => (item.attr as Record<string, unknown>).content)).toEqual(["@author"]);
    expect(visible.filter(item => item.tag === "link" && (item.attr as Record<string, unknown>).hreflang === "en-US")).toHaveLength(1);
  });

  it("applies managed and mirror precedence consistently across layers and reactive text", async () => {
    const reactiveTitle = State("Ordinary reactive title");
    const reactiveDescription = State("Ordinary reactive description");
    const ReactiveManagedPage = class extends Page {
      override body() { return "managed"; }
      override head() {
        return <><title>{reactiveTitle}</title><meta name="description" content={reactiveDescription}/><Seo precedence="managed" title="Managed title" description="Managed description" /></>;
      }
    };
    route("/managed-reactive")(ReactiveManagedPage);
    const reactiveApp = new Yvee({ history: false });
    reactiveApp.register(ReactiveManagedPage);
    const reactiveHTML = await reactiveApp.renderHTML("/managed-reactive");
    expect(reactiveHTML).toContain("<title data-yv=\"root\">Managed title</title>");
    expect(reactiveHTML).toContain('name="description" content="Managed description"');
    expect(reactiveHTML).toContain('property="og:title" content="Managed title"');
    expect(reactiveHTML).toContain('property="og:description" content="Managed description"');
    expect(reactiveHTML).not.toContain("Ordinary reactive");

    const managedDefaults = new Yvee({ history: false });
    managedDefaults.head({
      elements: [new DOM("title", {}, ["App ordinary title"]), new DOM("meta", { name: "description", content: "App ordinary description" }, [])],
      seo: Seo({ precedence: "managed", title: "App managed title", description: "App managed description" }),
    });
    const managedDefaultsHTML = await managedDefaults.renderHTML("/");
    expect(managedDefaultsHTML).toContain("<title data-yv=\"root\">App managed title</title>");
    expect(managedDefaultsHTML).toContain('name="description" content="App managed description"');
    expect(managedDefaultsHTML).not.toContain("App ordinary");

    const MirrorRoute = class extends Page {
      override body() { return "mirror"; }
      override head() { return <Seo title="Route managed title" description="Route managed description"/>; }
    };
    route("/mirror-app-defaults")(MirrorRoute);
    const mirrorApp = new Yvee({ history: false });
    mirrorApp.head({
      elements: [new DOM("title", {}, ["App ordinary title"]), new DOM("meta", { name: "description", content: "App ordinary description" }, [])],
    });
    mirrorApp.register(MirrorRoute);
    const mirrorHTML = await mirrorApp.renderHTML("/mirror-app-defaults");
    expect(mirrorHTML).toContain("App ordinary title");
    expect(mirrorHTML).toContain('property="og:title" content="App ordinary title"');
    expect(mirrorHTML).toContain('name="description" content="App ordinary description"');
    expect(mirrorHTML).toContain('property="og:description" content="App ordinary description"');
    expect(mirrorHTML).not.toContain("Route managed title</title>");
  });

  it("preserves an invalid manual alternate when filtering managed language identities", async () => {
    const config = await resolveHeadSeo({
      seo: Seo({ alternates: [{ hreflang: "en-US", href: "https://example.test/en" }] }),
      link: [{ rel: "alternate", hreflang: "invalid_tag", href: "https://example.test/manual" }],
    });
    expect(config.link).toEqual([{ rel: "alternate", hreflang: "invalid_tag", href: "https://example.test/manual" }]);
  });

  it("keeps reactive ordinary text when managed precedence omits that field", async () => {
    const resolve = async (seo: ReturnType<typeof Seo>) => {
      const title = State("Reactive ordinary title");
      const description = State("Reactive ordinary description");
      const resolved = await resolveHeadSeo({
        seo,
        elements: [new DOM("title", {}, [title]), new DOM("meta", { name: "description", content: description }, [])],
      });
      return { resolved, title, description };
    };

    const bothFallback = await resolve(Seo({ precedence: "managed", canonical: "https://example.test/fallback" }));
    const fallbackTitle = bothFallback.resolved.elements?.find(element => element instanceof DOM && element.tag === "title") as DOM | undefined;
    const fallbackDescription = bothFallback.resolved.elements?.find(element => element instanceof DOM && element.tag === "meta" && (element.attr as Record<string, unknown>).name === "description") as DOM | undefined;
    const fallbackOgTitle = bothFallback.resolved.elements?.find(element => element instanceof DOM && (element.attr as Record<string, unknown>).property === "og:title") as DOM | undefined;
    const fallbackOgDescription = bothFallback.resolved.elements?.find(element => element instanceof DOM && (element.attr as Record<string, unknown>).property === "og:description") as DOM | undefined;
    expect(fallbackTitle?.ctx[0]).toBe(bothFallback.title);
    expect((fallbackDescription?.attr as Record<string, unknown>).content).toBe(bothFallback.description);
    expect((fallbackOgTitle?.attr as Record<string, unknown>).content).toBe(bothFallback.title);
    expect((fallbackOgDescription?.attr as Record<string, unknown>).content).toBe(bothFallback.description);
    expect(bothFallback.resolved.title).toBeUndefined();
    expect(bothFallback.resolved.description).toBeUndefined();
    bothFallback.title.value = "Updated ordinary title";
    bothFallback.description.value = "Updated ordinary description";
    expect(((fallbackOgTitle?.attr as Record<string, unknown>).content as { value: string }).value).toBe("Updated ordinary title");
    expect(((fallbackOgDescription?.attr as Record<string, unknown>).content as { value: string }).value).toBe("Updated ordinary description");

    const titleManaged = await resolve(Seo({ precedence: "managed", title: "Managed title", canonical: "https://example.test/title" }));
    expect(titleManaged.resolved.title).toBe("Managed title");
    expect(titleManaged.resolved.elements?.some(element => element instanceof DOM && element.tag === "title")).toBe(false);
    const titleManagedDescription = titleManaged.resolved.elements?.find(element => element instanceof DOM && element.tag === "meta" && (element.attr as Record<string, unknown>).name === "description") as DOM | undefined;
    const titleManagedOgDescription = titleManaged.resolved.elements?.find(element => element instanceof DOM && (element.attr as Record<string, unknown>).property === "og:description") as DOM | undefined;
    expect((titleManagedDescription?.attr as Record<string, unknown>).content).toBe(titleManaged.description);
    expect((titleManagedOgDescription?.attr as Record<string, unknown>).content).toBe(titleManaged.description);

    const descriptionManaged = await resolve(Seo({ precedence: "managed", description: "Managed description", canonical: "https://example.test/description" }));
    expect(descriptionManaged.resolved.description).toBe("Managed description");
    expect(descriptionManaged.resolved.elements?.some(element => element instanceof DOM && element.tag === "meta" && (element.attr as Record<string, unknown>).name === "description")).toBe(false);
    const descriptionManagedTitle = descriptionManaged.resolved.elements?.find(element => element instanceof DOM && element.tag === "title") as DOM | undefined;
    const descriptionManagedOgTitle = descriptionManaged.resolved.elements?.find(element => element instanceof DOM && (element.attr as Record<string, unknown>).property === "og:title") as DOM | undefined;
    expect(descriptionManagedTitle?.ctx[0]).toBe(descriptionManaged.title);
    expect((descriptionManagedOgTitle?.attr as Record<string, unknown>).content).toBe(descriptionManaged.title);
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

  it("mirrors default ordinary JSX metadata when a route provides managed text", async () => {
    const app = new Yvee<Data>({ history: false });
    app.head({ elements: [await <title>Default title</title>, await <meta name="description" content="Default description"/>] });
    app.register(ArticlePage);
    const html = await app.renderHTML("/articles/one", { data: { article: { slug: "one", title: "Route SEO", summary: "Route summary", url: "https://example.test/one" } } });
    expect(html).toContain("<title data-yv=\"root\">Default title</title>");
    expect(html).toContain('name="description" content="Default description"');
    expect(html).toContain('property="og:title" content="Default title"');
    expect(html).toContain('property="og:description" content="Default description"');
    expect(html).not.toContain("Route SEO</title>");
    expect(html).not.toContain('property="og:description" content="Route summary"');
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

it("preserves marker error priority, string checks and semantic validation", async () => {
  const resolve = (attrs: Record<string, string | boolean>) => resolveHeadSeo({ seo: new DOM("yv-seo", attrs, []) });
  await expect(resolve({ "data-index": "false", "data-title": false })).rejects.toThrow("Seo index must be a boolean.");
  for (const key of ["title", "description", "canonical", "image", "precedence", "type", "locale", "twitterSite", "twitterCreator"]) {
    await expect(resolve({ ["data-" + key]: false })).rejects.toThrow("Seo " + key + " must be a string.");
  }
  await expect(resolve({ "data-precedence": "other" })).rejects.toThrow("Seo precedence must be page, managed, or mirror.");
  await expect(resolve({ "data-title": "", "data-alternates": "{" })).rejects.toThrow("Seo alternates must contain valid serialized data.");
  expect(() => Seo({ locale: "bad" })).toThrow("Seo locale");
});

it("collects an asynchronous nested marker exactly once and preserves an explicit false index", async () => {
  let calls = 0;
  async function Marker() {
    await Promise.resolve();
    calls++;
    return <Seo title="Nested" index={false} canonical="https://example.test/article" />;
  }
  const elements = [await <><><Marker /></></>];
  const head = await resolveHeadSeo({ elements });
  expect(calls).toBe(1);
  expect(head.title).toBe("Nested");
  expect(head.elements?.filter(el => el.tag === "meta").map(el => el.attr)).toContainEqual({ name: "robots", content: "noindex" });
  expect(head.elements?.filter(el => el.tag === "link").map(el => el.attr)).toEqual([{ rel: "canonical", href: "https://example.test/article" }]);
});
