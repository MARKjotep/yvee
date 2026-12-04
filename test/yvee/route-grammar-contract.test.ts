import { describe, expect, it } from "bun:test";
import { RouteBook } from "../../src/yvee/routing/routes";
import { Page } from "../../src/yvee/pages/page";
import { SocketController } from "../../src/yvee/platform/websocket";

describe("route grammar contracts", () => {
  it("treats an asterisk as a literal segment", () => {
    const routes = new RouteBook();
    class AssetPage extends Page {}
    routes.add("/assets/*", AssetPage);

    expect(routes.find("/assets/*")?.entry.controller).toBe(AssetPage);
    expect(routes.find("/assets/logo.svg")).toBeUndefined();
    expect(routes.find("/assets/*/details")).toBeUndefined();
  });

  it("keeps registration order when a literal asterisk overlaps a parameter", () => {
    class FilePage extends Page {}
    class StarPage extends Page {}

    const cases = [
      { first: "/files/:name", second: "/files/*", expected: FilePage },
      { first: "/files/*", second: "/files/:name", expected: StarPage },
    ];

    for (const item of cases) {
      const routes = new RouteBook();
      const controllers = new Map<string, typeof Page>([
        ["/files/:name", FilePage],
        ["/files/*", StarPage],
      ]);
      routes.add(item.first, controllers.get(item.first)!);
      routes.add(item.second, controllers.get(item.second)!);

      expect(routes.find("/files/*")?.entry.controller).toBe(item.expected);
    }
  });

  it("rejects normalized duplicates on one transport while allowing another", () => {
    const routes = new RouteBook("/app/");
    class ItemPage extends Page {}
    class ItemSocket extends SocketController {}

    routes.add("/items/:id", ItemPage, "page");
    expect(() => routes.add("//items/:id/", ItemPage, "page")).toThrow(
      "Route already registered: /app/items/:id",
    );

    routes.add("/items/:id/", ItemSocket, "socket");
    expect(routes.find("/app/items/42", "page")?.entry.controller).toBe(ItemPage);
    expect(routes.find("/app/items/42", "socket")?.entry.controller).toBe(ItemSocket);
  });
});
