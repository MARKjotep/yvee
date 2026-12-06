import { Page, Seo, State, route, type PageFetchContext } from "yvee";
import { publicOrigin, underBase } from "../client-config";

type Article = {
  slug: "glasshouse-morning" | "winter-seeds" | "seedling-notes" | "card-render-error";
  title: string;
  description: string;
  image?: string;
  imageMetadata?: { width: number; height: number; type: string; alt: string };
};

const articles: Record<Article["slug"], Article> = {
  "glasshouse-morning": {
    slug: "glasshouse-morning",
    title: "A Morning in the Glasshouse",
    description: "Notes on light, seedlings, and a quiet morning in the glasshouse.",
    image: `${publicOrigin}${underBase("/assets/greenhouse-hero.png")}`,
    imageMetadata: { width: 1200, height: 630, type: "image/png", alt: "Seedlings growing in a glasshouse" },
  },
  "winter-seeds": {
    slug: "winter-seeds",
    title: "Saving Seeds for Winter",
    description: "A practical guide to drying and storing seeds through winter.",
    image: `${publicOrigin}${underBase("/assets/greenhouse-hero.png?card=winter-seeds")}`,
    imageMetadata: { width: 800, height: 800, type: "image/png", alt: "Seeds saved for winter" },
  },
  "seedling-notes": {
    slug: "seedling-notes",
    title: "Seedling Notes",
    description: "Small notes from the greenhouse bench.",
  },
  "card-render-error": {
    slug: "card-render-error",
    title: "Card Render Recovery",
    description: "A page whose social card lookup fails gracefully.",
    image: `${publicOrigin}${underBase("/assets/greenhouse-hero.png?card=unavailable")}`,
    imageMetadata: { width: 1200, height: 630, type: "image/png", alt: "Unavailable card source" },
  },
};

async function resolveArticleCard(article: Article): Promise<Pick<Article, "image" | "imageMetadata">> {
  if (article.slug === "card-render-error") throw new Error("Seeded card renderer failure");
  return {
    ...(article.image === undefined ? {} : { image: article.image }),
    ...(article.imageMetadata === undefined ? {} : { imageMetadata: article.imageMetadata }),
  };
}

export class SeoReferenceRoute extends Page<{ article?: Article }> {
  override async fetch({ params }: PageFetchContext<{ article?: Article }>) {
    const slug = params.slug as Article["slug"] | undefined;
    const article = slug && Object.hasOwn(articles, slug) ? articles[slug] : undefined;
    if (!article) throw new Response("Article not found", { status: 404 });
    try {
      const card = await resolveArticleCard(article);
      return { article: { ...article, ...card } };
    } catch {
      const { image: _image, imageMetadata: _imageMetadata, ...articleWithoutCard } = article;
      return { article: articleWithoutCard };
    }
  }

  override head() {
    const article = this.data.article;
    if (!article) return;
    return (
      <>
      <title>{State(article.title)}</title>
      <meta name="description" content={State(article.description)} />
      <Seo
        canonical={`${publicOrigin}${underBase(`/articles/${encodeURIComponent(article.slug)}`)}`}
        {...(article.image === undefined ? {} : { image: article.image })}
        {...(article.imageMetadata === undefined ? {} : { imageMetadata: article.imageMetadata })}
        type="article"
        locale="en_US"
        twitterSite="@yvee"
        {...(article.slug === "glasshouse-morning" ? { twitterCreator: "@gardener" } : {})}
        themeColor={{ default: article.slug === "winter-seeds" ? "#f4ead2" : "#eef3e7", dark: "#20231d" }}
        alternates={[{ hreflang: "en-US", href: `${publicOrigin}${underBase(`/articles/${encodeURIComponent(article.slug)}`)}` }, { hreflang: "x-default", href: `${publicOrigin}${underBase("/articles/glasshouse-morning")}` }]}
      />
      </>
    );
  }

  override body() {
    const article = this.data.article;
    if (!article) return <main><h1>Article unavailable</h1></main>;
    const slugs: Article["slug"][] = ["glasshouse-morning", "winter-seeds", "seedling-notes", "card-render-error"];
    const otherSlug = slugs[(slugs.indexOf(article.slug) + 1) % slugs.length]!;
    const other = articles[otherSlug];
    return (
      <main data-seo-article={article.slug}>
        <h1>{article.title}</h1>
        <p>{article.description}</p>
        <a href={underBase(`/articles/${other.slug}`)} data-next-article={other.slug}>
          Read {other.title}
        </a>
      </main>
    );
  }
}

route("/articles/:slug")(SeoReferenceRoute);
