import { describe, expect, it } from "bun:test";
import { createGuard, Rossa } from "rossa";
import { MissingPage, Page, route as pageRoute, Yvee } from "../../../src/yvee";

@pageRoute("/")
class HomePage extends Page {
  override body() {
    return "Rossa forwarded the request to Yvee.";
  }
}

function createHost(base: "/" | "/journal" = "/") {
  const app = new Yvee({ base, history: false });
  app.register(HomePage);
  app.error(404, MissingPage);
  const render = app.server();
  const host = new Rossa({ basePath: base === "/" ? "" : base });

  host.use(createGuard(async ({ req }, next) => {
    if (req.method !== "GET") return next();
    const { html, status } = await render.withStatus({
      url: req.request.url,
      signal: req.request.signal,
    });
    return new Response(html, {
      status,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }, { id: "yvee-ssr-boundary-test" })());

  return { host, base };
}

function requestPath(base: "/" | "/journal", path: string): string {
  return `${base === "/" ? "" : base}${path}` || "/";
}

async function get(host: Rossa, base: "/" | "/journal", path: string) {
  const url = new URL(requestPath(base, path), "https://compat.example.test");
  return host.test(new Request(url));
}

for (const base of ["/", "/journal"] as const) {
  describe(`Rossa-forwarded Yvee SSR path boundaries at ${base}`, () => {
    it("returns the Yvee 404 document for encoded and oversized paths", async () => {
      const { host } = createHost(base);
      const paths = [
        "/%252e",
        "/..%2f..%2fetc%2fpasswd",
        "/%00",
        `/${"a".repeat(8192)}`,
      ];

      for (const path of paths) {
        const response = await get(host, base, path);
        const html = await response.text();
        expect(response.status, path.slice(0, 80)).toBe(404);
        expect(response.headers.get("content-type")).toContain("text/html");
        expect(html).toContain('data-error="404"');
        expect(html).toContain("Page not found");
      }
    });

    it("strips query and trailing slash from missing-page text", async () => {
      const { host } = createHost(base);
      const response = await get(host, base, "/missing/?source=rossa");
      const html = await response.text();

      expect(response.status).toBe(404);
      const expectedPath = base === "/" ? "/missing" : "/journal/missing";
      expect(html).toContain(`Page not found: ${expectedPath}`);
      expect(html).not.toContain("source=rossa");
    });
  });
}

describe("Rossa-forwarded Yvee missing-page escaping", () => {
  it("encodes markup in the missing-page label", async () => {
    const { host } = createHost();
    const response = await get(host, "/", "/<script>alert(1)</script>");
    const html = await response.text();

    expect(response.status).toBe(404);
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("Page not found: /%3Cscript%3Ealert(1)%3C/script%3E");
  });
});
