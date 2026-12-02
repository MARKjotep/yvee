import { describe, expect, it } from "bun:test";
import { RouteBook, defineRoute, route, routeMetadata, socketRoute } from "../../src/yvee/routing/routes";
import { Page } from "../../src/yvee/pages/page";
import { SocketController } from "../../src/yvee/platform/websocket";
import { Yvee } from "../../src/yvee";
import { toURL } from "../../src/yvee/routing/path";

@route("/users/:id")
class UserPage extends Page {}

@socketRoute("/users/:id")
class ChatSocket extends SocketController {}

describe("Yvee routing", () => {
  it("defines normalized typed route paths and builds encoded URLs", () => {
    const userRoute = defineRoute("users/:id/");
    const teamRoute = defineRoute("/teams/:team/users/:user_id");
    const homeRoute = defineRoute("/");

    expect(userRoute.path).toBe("/users/:id");
    expect(userRoute.to({ id: "42 a/b" })).toBe("/users/42%20a%2Fb");
    expect(teamRoute.to({ team: "雪 team", user_id: 12 })).toBe("/teams/%E9%9B%AA%20team/users/12");
    expect(homeRoute.path).toBe("/");
    expect(homeRoute.to()).toBe("/");
    expect(`${userRoute.to({ id: 7 })}?tab=details#top`).toBe("/users/7?tab=details#top");

    const routes = new RouteBook();
    routes.add(userRoute.path, UserPage);
    expect(routes.find(userRoute.to({ id: "42 a" }))?.params).toEqual({ id: "42 a" });
  });

  it("uses the route compiler to reject invalid and duplicate parameter names", () => {
    expect(() => defineRoute("/users/:bad-name")).toThrow("Invalid route parameter");
    expect(() => defineRoute("/teams/:id/members/:id")).toThrow("Invalid route parameter");
  });

  it("lists unique page paths with base paths and sample parameter values", () => {
    const app = new Yvee({ base: "/app" });
    app.route("/")(Page);
    app.route("/users/:id")(UserPage);
    app.route("/users/id")(Page);
    app.route("/teams/:team/users/:user_id")(Page);
    app.register(ChatSocket);
    app.routes.add("/chat", ChatSocket, "socket");

    expect(app.listPaths()).toEqual([
      "/app", "/app/users/id", "/app/teams/team/users/user_id",
    ]);
    expect(app.listRoutes("page")[1]?.path).toBe("/app/users/:id");
    expect(new Yvee().listPaths()).toEqual([]);
    expect(new Yvee().register(UserPage).listPaths()).toEqual(["/users/id"]);
  });

  it("normalizes paths and captures decoded named parameters", () => {
    const routes = new RouteBook("/app");
    routes.add("/users/:id/", UserPage);

    const match = routes.find("/app//users/42%20a/?tab=details");

    expect(match?.entry.path).toBe("/app/users/:id");
    expect(match?.params).toEqual({ id: "42 a" });
  });

  it("keeps route grammar consistent for encoded, Unicode, base and malformed paths", () => {
    const routes = new RouteBook("/portal//v1/");
    class LiteralPage extends Page {}
    class ParamPage extends Page {}
    routes.add("/users/:id", ParamPage);
    routes.add("/users/new", LiteralPage);
    routes.add("/café/:slug", ParamPage);

    const cases = [
      { input: "/portal/v1/users/42%20a?tab=details#top", path: "/portal/v1/users/42%20a", id: "42 a", controller: ParamPage },
      { input: "/portal/v1/users/a%2Fb", path: "/portal/v1/users/a%2Fb", id: "a/b", controller: ParamPage },
      { input: "/portal/v1/users/new/", path: "/portal/v1/users/new", id: "new", controller: ParamPage },
      { input: "/portal/v1/caf%C3%A9/%E9%9B%AA", path: "/portal/v1/caf%C3%A9/%E9%9B%AA", id: "雪", controller: ParamPage },
      { input: "/portal/v1/users/%E0%A4%A", path: "/portal/v1/users/%E0%A4%A", id: "uri-error", controller: ParamPage },
    ];

    // The broad parameter registration intentionally precedes the literal
    // registration. Existing first-registration precedence is public behavior.
    for (const item of cases) {
      const url = toURL(item.input);
      expect(url.path).toBe(item.path);
      if (item.id === "uri-error") {
        expect(() => routes.find(url.path)).toThrow(URIError);
        continue;
      }
      const match = routes.find(url.path);
      expect(match?.entry.controller).toBe(item.controller);
      expect(match?.params.id ?? match?.params.slug).toBe(item.id);
    }

    // A route added first continues to win when literal and parameter
    // expressions overlap; transport remains part of registration identity.
    const precedence = new RouteBook("/portal");
    precedence.add("/users/new", LiteralPage);
    precedence.add("/users/:id", ParamPage);
    expect(precedence.find(toURL("/portal/users/new").path)?.entry.controller).toBe(LiteralPage);
    expect(precedence.find(toURL("/portal/users/other").path)?.entry.controller).toBe(ParamPage);
  });

  it("allows a page and socket route to share a path", () => {
    const routes = new RouteBook();
    routes.add("/users/:id", UserPage);
    routes.add("/users/:id", ChatSocket, "socket");

    expect(routes.find("/users/17")?.entry.controller).toBe(UserPage);
    expect(routes.find("/users/17", "socket")?.entry.controller).toBe(ChatSocket);
  });

  it("registers decorated page and socket routes", () => {
    const routes = new RouteBook("/app");
    for (const metadata of routeMetadata(UserPage)) {
      routes.add(metadata.path, UserPage, metadata.transport);
    }
    for (const metadata of routeMetadata(ChatSocket)) {
      routes.add(metadata.path, ChatSocket, metadata.transport);
    }

    expect(routes.find("/app/users/17")?.params).toEqual({ id: "17" });
    expect(routes.find("/app/users/17", "socket")?.params).toEqual({ id: "17" });
  });

  it("uses the same encoded Unicode and base route for SSR matching", async () => {
    class UnicodePage extends Page {
      override body() { return `slug=${this.params.slug}`; }
    }
    const app = new Yvee({ base: "/portal", history: false });
    app.register(route("/café/:slug")(UnicodePage));

    const result = await app.server().withStatus({ url: "/portal/caf%C3%A9/%E9%9B%AA?view=full#details" });
    expect(result.status).toBe(200);
    expect(result.html).toContain("slug=雪");
  });
});

