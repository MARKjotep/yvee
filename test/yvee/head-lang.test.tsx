import { describe, expect, it } from "bun:test";
import { Page, route, Yvee } from "../../src";

@route("/english")
class EnglishPage extends Page {
  override lang = undefined;
  override head() { return { title: "Inherited title", lang: "ignored" }; }
  override body() { return <p>English</p>; }
}

@route("/spanish")
class SpanishPage extends Page {
  override lang = "es-MX";
  override head() { return <title>Spanish JSX title</title>; }
  override body() { return <p>Spanish</p>; }
}

@route("/unsafe")
class UnsafePage extends Page {
  override body() { return <p>Unsafe</p>; }
}

describe("document language", () => {
  it("keeps the legacy English SSR default", async () => {
    const app = new Yvee({ history: false });
    app.register(EnglishPage);
    expect(await app.renderHTML("/english")).toContain('<html lang="en">');
  });

  it("uses the latest app default and inherits it through independent page metadata", async () => {
    const app = new Yvee({ history: false });
    app.register(EnglishPage);
    app.head({ lang: "fr" }).head({ title: "App title" }).head({ lang: "en" });
    const html = await app.renderHTML("/english");
    expect(html).toContain('<html lang="en">');
    expect(html).toContain("Inherited title");
    expect(html).not.toContain('lang="ignored"');
  });

  it("lets Page.lang override the app default while keeping JSX head output", async () => {
    const app = new Yvee({ history: false });
    app.register(SpanishPage);
    app.head({ lang: "en" });
    const html = await app.renderHTML("/spanish");
    expect(html).toContain('<html lang="es-MX">');
    expect(html).toContain('<title data-yv="root">Spanish JSX title</title>');
  });

  it("escapes the language in SSR and charges the serialized tag to the byte budget", async () => {
    const app = new Yvee({ history: false });
    app.register(UnsafePage);
    app.head({ lang: 'en"><script>' });
    const html = await app.renderHTML("/unsafe");
    expect(html).toContain('<html lang="en&quot;&gt;&lt;script&gt;">');
    expect(html).not.toContain('<html lang="en"><script>');
    const bytes = new TextEncoder().encode(html).byteLength;
    expect(await app.server({ maxOutputBytes: bytes })({ url: "/unsafe" })).toBe(html);
    await expect(app.server({ maxOutputBytes: bytes - 1 })({ url: "/unsafe" }))
      .rejects.toMatchObject({ name: "ServerOutputLimitError", maxOutputBytes: bytes - 1 });
  });
});
