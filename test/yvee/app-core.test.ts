import { describe, expect, it } from "bun:test";
import { YveeAppCore } from "../../src/yvee/app/core";
import { Yvee } from "../../src/yvee/app";
import { Page } from "../../src/yvee/pages/page";
import { toURL } from "../../src/yvee/routing/path";

type Data = { account: string };

class TestApp extends YveeAppCore<Data, TestApp> {
  constructor() {
    super("core-test", "/app");
    this.bindApp(this);
  }

  loadURL(url: ReturnType<typeof toURL>, signal: AbortSignal) {
    return this.load(url, signal);
  }
}

class HomePage extends Page<Data> {
  override body() { return "home"; }
}

describe("shared app core", () => {
  it("shares route, guard, head and loading behavior for its bound facade", async () => {
    const app = new TestApp();
    const contexts: unknown[] = [];
    app.data = { account: "ada" };
    app.head({ title: "Shared defaults" });
    app.route("/users/:name")(HomePage);
    app.use(context => { contexts.push(context); });

    const loaded = await app.loadURL(toURL("/app/users/ada"), new AbortController().signal);

    expect(app.listRoutes()).toHaveLength(1);
    expect(app.listPaths()).toEqual(["/app/users/name"]);
    expect(app.values.title).toBe("Shared defaults");
    expect(loaded.kind).toBe("ready");
    expect(contexts).toHaveLength(1);
    expect((contexts[0] as { app: TestApp }).app).toBe(app);
    expect((loaded.kind === "ready" && loaded.page?.data.account)).toBe("ada");
  });

  it("preserves the legacy subclass app property and passes the app to guards", async () => {
    class CustomApp extends Yvee<Data> {
      app = "consumer-owned property";

      loadRoute(url: ReturnType<typeof toURL>) {
        return this.load(url, new AbortController().signal);
      }
    }
    class LegacyPage extends Page<Data> {
      override body() { return "legacy"; }
    }

    const app = new CustomApp();
    let guardApp: unknown;
    app.route("/")(LegacyPage);
    app.use(context => { guardApp = context.app; });

    const loaded = await app.loadRoute(toURL("/"));

    expect(app.app).toBe("consumer-owned property");
    expect(loaded.kind).toBe("ready");
    expect(guardApp).toBe(app);
  });
});
