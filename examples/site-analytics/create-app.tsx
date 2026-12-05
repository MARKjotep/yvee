import { Page, route, Yvee, type PageFetchContext } from "yvee";
import { basePath, enabled, underBase } from "./client-config";
import { emitCustomEvent, observeCustomEvents } from "./custom-events/event-bridge";

const preferenceKey = "yvee.site-analytics.delivery";

function deliveryPreferred(): boolean {
  try {
    return window.localStorage.getItem(preferenceKey) === "enabled";
  } catch {
    return false;
  }
}

export function createAnalyticsApp() {
  const app = new Yvee({ history: true, id: "analytics-example", client: clientPath(), base: basePath });
  if (enabled) {
    app.analytics(async event => {
      // Read the preference for every event so opting out takes effect immediately.
      if (!deliveryPreferred()) return;
      try {
        await fetch(underBase("/analytics"), {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            name: event.name,
            eventId: event.eventId,
            routePattern: event.routePattern,
            ...(event.previousRoute === undefined ? {} : { previousRoutePattern: event.previousRoute.routePattern }),
            source: event.source,
            commitMs: event.commitMs,
          }),
          credentials: "omit",
          referrerPolicy: "no-referrer",
          redirect: "error",
        });
      } catch {
        // Best effort only: no retry queue, browser storage, or navigation impact.
      }
    });
  }

  app.Main(content => (
    <main>
      <header><a href={underBase("/")}>Yvee field guide</a></header>
      <h1>Site analytics sample</h1>
      <p>Page views are grouped by declared route pattern. Try the article routes to see both visits group under one pattern.</p>
      <nav aria-label="Example routes">
        <a href={underBase("/")}>Home</a>{" · "}
        <a href={underBase("/articles/caching")}>Caching</a>{" · "}
        <a href={underBase("/articles/hydration")}>Hydration</a>
        {" · "}<a href={underBase("/events/signup")}>Signup event</a>
        {" · "}<a href={underBase("/events/product")}>Cart event</a>
      </nav>
      <section aria-label="Delivery preference">
        <p>Delivery is disabled by default. This preference applies immediately to future events.</p>
        <button type="button" on={{ click: () => {
          try { window.localStorage.setItem(preferenceKey, "enabled"); } catch { /* Remain disabled. */ }
        } }}>Allow analytics delivery</button>{" "}
        <button type="button" on={{ click: () => {
          try { window.localStorage.removeItem(preferenceKey); } catch { /* Already disabled. */ }
        } }}>Disable analytics delivery</button>
      </section>
      {content}
    </main>
  ));

  app.register(HomePage, ArticlePage, SignupEventPage, ProductEventPage);
  if (typeof window !== "undefined") {
    observeCustomEvents(event => console.info("App-owned analytics event", event));
  }
  return app;
}

class HomePage extends Page {
  override body() {
    return <p>Choose an article route. The callback receives the concrete path and its declared route pattern. This sample sends the pattern to its collector.</p>;
  }
}
route("/")(HomePage);

class ArticlePage extends Page<{ slug: string }> {
  override fetch({ params }: PageFetchContext<{ slug: string }>) {
    const slug = params.slug;
    if (!slug) throw new Response("Article not found", { status: 404 });
    return { slug };
  }

  override body() {
    return <p>Viewing the <strong>{this.data.slug}</strong> article. Both article visits use the <code>/articles/:slug</code> analytics group.</p>;
  }
}
route("/articles/:slug")(ArticlePage);

class SignupEventPage extends Page {
  override body() {
    return <section>
      <h2>Signup completion event</h2>
      <p>This business event is created by the example app, not by Yvee's page-view callback.</p>
      <button type="button" on={{ click: () => emitCustomEvent("signup_completed", { plan: "starter" }) }}>
        Complete sample signup
      </button>
    </section>;
  }
}
route("/events/signup")(SignupEventPage);

class ProductEventPage extends Page {
  override body() {
    return <section>
      <h2>Cart event</h2>
      <p>The payload is selected and minimized by the application.</p>
      <button type="button" on={{ click: () => emitCustomEvent("add_to_cart", { productId: 123, quantity: 1 }) }}>
        Add sample item to cart
      </button>
    </section>;
  }
}
route("/events/product")(ProductEventPage);

function clientPath(): string {
  return underBase("/client");
}
