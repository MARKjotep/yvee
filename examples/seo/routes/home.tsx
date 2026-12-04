import { Page, route } from "yvee";
import { listPublicArticles } from "../data";
import { underBase } from "../client-config";

export class HomePage extends Page {
  override head() {
    return (
      <meta
        name="description"
        content="A small example of route-owned SEO metadata with Yvee."
      />
    );
  }

  override body() {
    return (
      <main>
        <p>Yvee SEO reference</p>
        <h1>Field Notes</h1>
        <p>
          Choose an article to see its route-specific canonical and social
          metadata.
        </p>
        <ul>
          {listPublicArticles().map((article) => (
            <li>
              <a href={underBase(`/articles/${article.slug}`)}>
                {article.title}
              </a>
            </li>
          ))}
        </ul>
        <h2>More SEO routes</h2>
        <ul>
          <li><a href={underBase("/products/seed-kit")}>Seed kit product page</a></li>
          <li><a href={underBase("/guides")}>Guide collection</a></li>
        </ul>
      </main>
    );
  }
}

route("/")(HomePage);
