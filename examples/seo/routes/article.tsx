import { Page, Seo, error, route, type PageFetchContext } from "yvee";
import type { PublicArticle } from "../data";
import { loadPublicArticle } from "../data";
import { publicOrigin, underBase } from "../client-config";

type ArticleData = { article?: PublicArticle };

export class ArticlePage extends Page<ArticleData> {
  override async fetch({ params }: PageFetchContext<ArticleData>) {
    const article = loadPublicArticle(params.slug);
    if (!article) throw new Response("Article not found", { status: 404 });
    return { article };
  }

  override head() {
    const article = this.data.article;
    if (!article) return;
    const image = article.coverImage
      ? `${publicOrigin}${underBase(article.coverImage)}`
      : undefined;
    return (
      <Seo
        title={article.title}
        description={article.summary}
        canonical={`${publicOrigin}${underBase(`/articles/${encodeURIComponent(article.slug)}`)}`}
        index={article.index}
        {...(image === undefined ? {} : { image })}
      />
    );
  }

  override body() {
    const article = this.data.article;
    if (!article)
      return (
        <main>
          <h1>Article unavailable</h1>
        </main>
      );
    const otherSlug =
      article.slug === "glasshouse-morning"
        ? "winter-seeds"
        : "glasshouse-morning";
    const other = loadPublicArticle(otherSlug)!;
    return (
      <main data-article-slug={article.slug}>
        <p>Field Notes</p>
        <h1>{article.title}</h1>
        <p>{article.summary}</p>
        <a
          href={underBase(`/articles/${other.slug}`)}
          data-next-article={other.slug}
        >
          Read {other.title}
        </a>
        <p>
          <a href={underBase("/")}>All articles</a>
        </p>
      </main>
    );
  }
}
route("/articles/:slug")(ArticlePage);

@error(404)
export class NotFoundPage extends Page {
  override head() {
    return <Seo title="Article not found · Field Notes" index={false} />;
  }

  override body() {
    return (
      <main>
        <h1>Article not found</h1>
        <p>This public article is unavailable.</p>
        <a href={underBase("/")}>Home</a>
      </main>
    );
  }
}
