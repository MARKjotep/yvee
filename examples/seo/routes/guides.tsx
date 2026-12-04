import { Page, Seo, route } from "yvee";
import { publicOrigin, underBase } from "../client-config";
import { listPublicArticles } from "../data";

export class GuidesPage extends Page {
  override head() {
    return <Seo
      title="Growing Guides · Field Notes"
      description="Browse practical growing and seed-saving guides."
      canonical={`${publicOrigin}${underBase("/guides")}`}
      index={true}
    />;
  }

  override body() {
    return <main>
      <p>Collection SEO example</p>
      <h1>Growing Guides</h1>
      <p>This stable collection URL is canonical even when a visitor adds client-side filters or tracking query parameters.</p>
      <ul>{listPublicArticles().map(article => <li>
        <a href={underBase(`/articles/${article.slug}`)}>{article.title}</a>
      </li>)}</ul>
    </main>;
  }
}
route("/guides")(GuidesPage);
