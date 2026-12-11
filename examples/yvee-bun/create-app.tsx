import { chatPopup, ChatSocket } from "./chat/popup";
import { NotFoundPage } from "./routes/not-found";
import { Seo, Yvee } from "yvee";
import { basePath, client, publicOrigin, underBase } from "./client-config";
import { FeaturesRoute } from "./routes/features";
import { AsyncDOMRoute } from "./routes/async-dom";
import { DashboardRoute } from "./routes/dashboard";
import { HomeRoute } from "./routes/home";
import { MetadataRoute } from "./routes/metadata";
import { SeoReferenceRoute } from "./routes/seo-reference";
import { StudioRoute } from "./routes/studio";
import { TasksRoute } from "./routes/tasks";

export function createDemoApp() {
  const app = new Yvee({
    history: true,
    id: "root",
    client,
    base: basePath,
  });

  app.head({
    css: underBase("/styles/shared.css"),
    seo: Seo({
      title: "Yvee Field Notes",
      description: "Field notes from the Yvee greenhouse.",
      image: `${publicOrigin}${underBase("/assets/greenhouse-hero.png")}`,
    }),
  });

  app.onError = (error) => {
    console.error("Yvee page transition failed", error);
    window.dispatchEvent(
      new CustomEvent("yvee:notice", {
        detail: {
          tone:
            error instanceof Error && error.name === "RegionLeaveDenied"
              ? "warning"
              : "error",
          message: error instanceof Error ? error.message : String(error),
        },
      }),
    );
  };

  app.register(
    HomeRoute,
    FeaturesRoute,
    StudioRoute,
    MetadataRoute,
    SeoReferenceRoute,
    AsyncDOMRoute,
    DashboardRoute,
    TasksRoute,
    NotFoundPage,
    ChatSocket,
  );

  app.Main((content) => (
    <main class="app-shell">
      <nav class="site-nav" aria-label="Main navigation">
        <a class="site-brand" href={underBase("/")}>
          Yvee / Bun
        </a>
        <div class="site-nav__links">
          <a href={underBase("/")}>Home</a>
          <a href={underBase("/features")}>Features</a>
          <a href={underBase("/studio")}>Studio</a>
          <a href={underBase("/dashboard")}>Dashboard</a>
          <a href={underBase("/tasks")}>Tasks</a>
          <a href={underBase("/metadata")}>SSR data</a>
          <a href={underBase("/async-dom")}>Async DOM</a>
          <a href={underBase("/missing-page")}>404 demo</a>
        </div>
      </nav>
      {chatPopup(app.socket)}
      <div class="route-content">{content}</div>
    </main>
  ));

  return app;
}
