import { Page, Seo, route, type PageFetchContext } from "yvee";
import { publicOrigin, underBase } from "../client-config";

type Article = {
  slug: "glasshouse-morning" | "winter-seeds";
  title: string;
  description: string;
  image?: string;
};

const articles: Record<Article["slug"], Article> = {
  "glasshouse-morning": {
    slug: "glasshouse-morning",
    title: "A Morning in the Glasshouse",
    description: "Notes on light, seedlings, and a quiet morning in the glasshouse.",
    image: `${publicOrigin}${underBase("/assets/greenhouse-hero.png")}`,
  },
  "winter-seeds": {
    slug: "winter-seeds",
    title: "Saving Seeds for Winter",
    description: "A practical guide to drying and storing seeds through winter.",
  },
};

export class SeoReferenceRoute extends Page<{ article?: Article }> {
  override async fetch({ params }: PageFetchContext<{ article?: Article }>) {
    const slug = params.slug as Article["slug"] | undefined;
    const article = slug && Object.hasOwn(articles, slug) ? articles[slug] : undefined;
    if (!article) throw new Response("Article not found", { status: 404 });
    return { article };
  }

  override head() {
    const article = this.data.article;
    if (!article) return;
    return (
      <Seo
        title={article.title}
        description={article.description}
        canonical={`${publicOrigin}${underBase(`/articles/${encodeURIComponent(article.slug)}`)}`}
        {...(article.image === undefined ? {} : { image: article.image })}
      />
    );
  }

  override body() {
    const article = this.data.article;
    if (!article) return <main><h1>Article unavailable</h1></main>;
    const otherSlug = article.slug === "glasshouse-morning" ? "winter-seeds" : "glasshouse-morning";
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
