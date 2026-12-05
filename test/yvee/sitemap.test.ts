import { describe, expect, it } from "bun:test";
import { Page, route, socketRoute, Yvee } from "../../src/yvee";
import { renderSitemap } from "../../src/yvee/rendering/sitemap";

@route("/")
class HomePage extends Page {}

@route("/about")
class AboutPage extends Page {}

@route("/articles/:slug")
class ArticlePage extends Page {}

@route("/private")
class PrivatePage extends Page {}

@socketRoute("/socket/:id")
class SocketRoute {}

function appRoutes(base?: string) {
  const app = new Yvee({ history: false, ...(base ? { base } : {}) });
  app.register(HomePage, AboutPage, ArticlePage, PrivatePage, SocketRoute);
  return app.listRoutes();
}

const origin = "https://example.test";

describe("renderSitemap", () => {
  it("matches concrete public page paths including a mounted base", () => {
    const xml = renderSitemap({
      origin,
      routes: appRoutes("/journal"),
      entries: [
        { pathname: "/journal/" },
        { pathname: "/journal/about" },
        { pathname: "/journal/articles/glasshouse" },
        { pathname: "/journal/articles/blue-hour" },
        { pathname: "/journal/private", index: false },
      ],
    });
    expect(xml).toContain("https://example.test/journal/");
    expect(xml).toContain("https://example.test/journal/articles/glasshouse");
    expect(xml).toContain("https://example.test/journal/articles/blue-hour");
    expect(xml).not.toContain("/journal/private");
    expect(xml).not.toContain("/journal/socket/");
  });

  it("renders a deterministic empty sitemap and omits unknown modification dates", () => {
    const routes = appRoutes();
    expect(renderSitemap({ origin, routes, entries: [] })).toBe(
      '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>',
    );
    const xml = renderSitemap({ origin, routes, entries: [{ pathname: "/" }] });
    expect(xml).toContain("https://example.test/");
    expect(xml).not.toContain("<lastmod>");
  });

  it("escapes XML and retains concrete Unicode and encoded path data", () => {
    const xml = renderSitemap({
      origin,
      routes: appRoutes(),
      entries: [{ pathname: "/articles/café&tea%20time" }],
    });
    expect(xml).toContain("/articles/caf%C3%A9&amp;tea%20time");
  });

  it("collapses duplicate URLs with equal dates and rejects conflicting dates", () => {
    const routes = appRoutes();
    const xml = renderSitemap({
      origin,
      routes,
      entries: [
        { pathname: "/about", lastmod: "2026-12-05" },
        { pathname: "/about", lastmod: "2026-12-05" },
      ],
    });
    expect(xml.match(/<loc>/g)).toHaveLength(1);
    expect(xml.match(/<lastmod>/g)).toHaveLength(1);
    expect(() => renderSitemap({
      origin,
      routes,
      entries: [
        { pathname: "/about", lastmod: "2026-12-05" },
        { pathname: "/about", lastmod: "2026-12-06" },
      ],
    })).toThrow("Conflicting lastmod");
  });

  it("validates calendar dates, serializes Date timestamps in UTC, and uses a fallback", () => {
    const routes = appRoutes();
    const xml = renderSitemap({
      origin,
      routes,
      lastmod: new Date("2026-12-05T08:09:10.123+08:00"),
      entries: [
        { pathname: "/about", lastmod: "2024-02-29" },
        { pathname: "/articles/a", lastmod: new Date("2025-01-02T03:04:05Z") },
        { pathname: "/articles/b" },
      ],
    });
    expect(xml).toContain("<lastmod>2024-02-29</lastmod>");
    expect(xml).toContain("<lastmod>2025-01-02T03:04:05.000Z</lastmod>");
    expect(xml).toContain("<lastmod>2026-12-05T00:09:10.123Z</lastmod>");
    expect(() => renderSitemap({ origin, routes, entries: [{ pathname: "/about", lastmod: "2025-02-29" }] })).toThrow("calendar date");
    expect(() => renderSitemap({ origin, routes, lastmod: "2025-13-01", entries: [] })).toThrow("calendar date");
  });

  it("rejects malformed, unsafe, templated, unmatched, and non-page paths", () => {
    const routes = appRoutes();
    for (const pathname of ["//other.test/about", "https://other.test/about", "/about?x=1", "/about#top", "/../about", "/%2e%2e/about", "/articles/%2e%2e%2fabout", "/articles/%252e%252e%252fabout", "/articles/:slug", "/articles/%GG"]) {
      expect(() => renderSitemap({ origin, routes, entries: [{ pathname }] }), pathname).toThrow();
    }
    expect(() => renderSitemap({ origin, routes, entries: [{ pathname: "/missing" }] })).toThrow("does not match");
    expect(() => renderSitemap({ origin, routes, entries: [{ pathname: "/socket/123" }] })).toThrow("does not match");
  });

  it("rejects invalid origins, modification values, and sitemap URL protocol excess", () => {
    const routes = appRoutes();
    expect(() => renderSitemap({ origin: "javascript:alert(1)", routes, entries: [] })).toThrow("HTTP(S) origin");
    for (const invalidOrigin of ["https://example.test/a/..", "https://example.test?", "https://example.test#"]) {
      expect(() => renderSitemap({ origin: invalidOrigin, routes, entries: [] }), invalidOrigin).toThrow("origin");
    }
    for (const validOrigin of ["https://example.test", "https://example.test/"]) {
      expect(renderSitemap({ origin: validOrigin, routes, entries: [] })).toContain("<urlset");
    }
    expect(() => renderSitemap({ origin, routes, entries: [{ pathname: "/about", lastmod: "December 5, 2026" }] })).toThrow("YYYY-MM-DD");
    expect(() => renderSitemap({ origin, routes, entries: [{ pathname: `/articles/${"a".repeat(2_050)}` }] })).toThrow("character protocol limit");
    expect(() => renderSitemap({
      origin,
      routes: appRoutes(),
      entries: Array.from({ length: 50_001 }, (_value, index) => ({ pathname: `/articles/${index}` })),
    })).toThrow("more than 50000 URLs");
  });

  it("rejects a sitemap larger than 50 MB uncompressed", () => {
    const slug = "a".repeat(1_940);
    const entries = Array.from({ length: 26_300 }, (_value, index) => ({
      pathname: `/articles/${slug}${index.toString(16).padStart(4, "0")}`,
    }));
    expect(() => renderSitemap({ origin, routes: appRoutes(), entries })).toThrow("cannot exceed 52428800 UTF-8 bytes");
  });

  it("does not mutate registered route matchers", () => {
    const routes = appRoutes();
    const matcher = routes.find((route) => route.path === "/about")!.expression;
    matcher.lastIndex = 7;
    renderSitemap({ origin, routes, entries: [{ pathname: "/about" }] });
    expect(matcher.lastIndex).toBe(7);
  });
});
