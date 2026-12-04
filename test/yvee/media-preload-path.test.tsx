import { describe, expect, it } from "bun:test";
import { Page, route, Yvee } from "../../src/yvee";

@route("/about")
class AboutPage extends Page {
  override body() {
    return <p>About</p>;
  }
}

describe("image preload paths during server rendering", () => {
  it("resolves a relative image preload under a non-root app base", async () => {
    const app = new Yvee({ base: "/app", history: false });
    app.register(AboutPage);
    app.head({
      link: [{
        rel: "preload",
        as: "image",
        type: "image/png",
        href: "./media/hero.png",
      }],
    });

    const html = await app.renderHTML("/app/about");

    expect(html).toContain('<base href="/app/" data-yv="root">');
    expect(html).toContain('rel="preload"');
    expect(html).toContain('as="image"');
    expect(html).toContain('type="image/png"');
    expect(html).toContain('href="/app/media/hero.png"');
    expect(html).not.toContain('href="./media/hero.png"');
  });
});
