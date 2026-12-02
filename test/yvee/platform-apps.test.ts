import { describe, expect, it } from "bun:test";
import { BrowserYvee } from "../../src/browser";
import { ServerYvee } from "../../src/server";
import { Page, route } from "../../src/yvee";

type Data = { account?: string };

@route("/account")
class AccountPage extends Page<Data> {
  override body() { return `account:${this.data.account ?? "none"}`; }
}

describe("platform app facades", () => {
  it("registers decorated routes and passes the facade to server guards", async () => {
    const app = new ServerYvee<Data>({ base: "/portal", id: "server-app" });
    const seen: unknown[] = [];
    app.register(AccountPage);
    app.use(context => { seen.push(context.app); });

    const result = await app.server().withStatus({ url: "/portal/account", data: { account: "ada" } });

    expect(result.status).toBe(200);
    expect(result.html).toContain("account:ada");
    expect(seen).toEqual([app]);
    expect(app.listPaths()).toEqual(["/portal/account"]);
    expect(result.html).toContain("/index.js");
  });

  it("returns existing status contracts and releases each request's resources", async () => {
    const app = new ServerYvee<Data>();
    let active = 0;
    const renderer = app.server({ dataFactory: ({ onDispose }) => {
      active++;
      onDispose(() => { active--; });
      return { account: "request" };
    } });

    const found = await renderer.withStatus({ url: "/missing" });

    expect(found.status).toBe(404);
    expect(found.html).toContain("data-error=\"404\"");
    expect(active).toBe(0);
    await expect(app.renderHTML("/missing")).resolves.toContain("data-error=\"404\"");
  });

  it("renders on the server without reading browser storage", async () => {
    const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
    const forbiddenStorage = () => { throw new Error("SSR must not access browser storage"); };
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: Object.defineProperties({ location: { href: "http://localhost/" } }, {
        localStorage: { configurable: true, get: forbiddenStorage },
        sessionStorage: { configurable: true, get: forbiddenStorage },
      }),
    });
    try {
      const app = new ServerYvee<Data>();
      app.register(AccountPage);
      const result = await app.server().withStatus({ url: "/account", data: { account: "ada" } });

      expect(result.status).toBe(200);
      expect(result.html).toContain("account:ada");
    } finally {
      if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
      else Reflect.deleteProperty(globalThis, "window");
    }
  });

  it("keeps the browser facade startup script-free and the platform entries share identity", async () => {
    const browser = new BrowserYvee<Data>({ id: "browser-app" });
    const [browserEntry, serverEntry, root] = await Promise.all([
      import("../../src/browser"), import("../../src/server"), import("../../src/yvee"),
    ]);

    expect(browser.values.script).toBeUndefined();
    expect(browserEntry.Page).toBe(serverEntry.Page);
    expect(browserEntry.Page).toBe(root.Page);
    expect(browserEntry.route).toBe(serverEntry.route);
    expect(browserEntry.route).toBe(root.route);
    await expect(browser.mount({ data: { account: "explicit" } })).resolves.toBeInstanceOf(Function);
  });
});
