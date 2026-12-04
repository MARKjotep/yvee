import { describe, expect, it } from "bun:test";
import { Methods, Rossa, route as httpRoute, type ctx } from "rossa";
import { Page, route as pageRoute, Yvee } from "../../../src/yvee";

@pageRoute("/articles/:slug")
class ArticlePage extends Page {
  override fetch() {
    if (this.params.slug === "missing") {
      throw new Response(null, { status: 404 });
    }
    return {};
  }

  override body() {
    return `Article: ${this.params.slug}`;
  }
}

for (const base of ["/", "/journal"] as const) {
  describe(`Rossa 0.2.1 SSR handoff at ${base}`, () => {
    const yvee = new Yvee({ base, history: false });
    yvee.register(ArticlePage);
    const render = yvee.server();
    const prefix = base === "/" ? "" : base;

    class RenderPage extends Methods {
      async get({ req }: ctx) {
        const { html, status } = await render.withStatus({
          url: req.request.url,
          signal: req.request.signal,
        });
        return new Response(html, {
          status,
          headers: {
            "content-type": "text/html; charset=utf-8",
            "cache-control": "no-store",
          },
        });
      }
    }

    @httpRoute("/articles/:slug")
    class Article extends RenderPage {}

    const host = new Rossa({ basePath: prefix });
    host.register(Article);

    it("dispatches the inherited method and returns Yvee's route document", async () => {
      const response = await host.test(new Request(`https://compat.example.test${prefix}/articles/seed-kit`));

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("text/html; charset=utf-8");
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(await response.text()).toContain("Article: seed-kit");
    });

    it("preserves Yvee's 404 response for a registered route", async () => {
      const response = await host.test(new Request(`https://compat.example.test${prefix}/articles/missing`));

      expect(response.status).toBe(404);
      expect(response.headers.get("content-type")).toBe("text/html; charset=utf-8");
      expect(await response.text()).toContain("<body");
    });
  });
}
