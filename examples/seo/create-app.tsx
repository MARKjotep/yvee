import { Seo, Yvee } from "yvee";
import { basePath, publicOrigin, underBase } from "./client-config";
import { HomePage } from "./routes/home";
import { ArticlePage, NotFoundPage } from "./routes/article";
import { ProductPage } from "./routes/product";
import { GuidesPage } from "./routes/guides";

export function createSeoApp() {
  const app = new Yvee({
    history: true,
    id: "seo-root",
    client: underBase("/client"),
    base: basePath,
  });

  app.head({
    // Explicit app title wins over the Seo title in this same defaults layer.
    title: "Yvee Field Notes",
    seo: Seo({
      title: "Fallback marker title",
      description: "Field notes from the Yvee greenhouse.",
      image: `${publicOrigin}${underBase("/assets/field-notes.svg")}`,
      index: true,
    }),
  });

  app.Main(content => (
    <div class="seo-example">
      <header>
        <a href={underBase("/")}>Yvee Field Notes</a>
      </header>
      {content}
    </div>
  ));

  app.register(HomePage, ArticlePage, ProductPage, GuidesPage, NotFoundPage);
  return app;
}
