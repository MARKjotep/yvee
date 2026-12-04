import { describe, expect, it } from "bun:test";
import { Page } from "../../src/yvee/pages/page";
import { RouteBook } from "../../src/yvee/routing/routes";
import { toURL } from "../../src/yvee/routing/path";

describe("route URL edge cases", () => {
  it("rejects empty declarations and normalizes slash-only declarations to the base root", () => {
    class HomePage extends Page {}
    const routes = new RouteBook("/app/");

    expect(() => routes.add("", HomePage)).toThrow();
    expect(routes.add("/", HomePage).path).toBe("/app");
    expect(routes.find("/app/")?.entry.controller).toBe(HomePage);
    expect(() => routes.add("////", HomePage)).toThrow(
      "Route already registered: /app",
    );
  });

  it("uses registration order for parameter patterns with the same shape", () => {
    class IdPage extends Page {}
    class NamePage extends Page {}
    const routes = new RouteBook();

    routes.add("/users/:id", IdPage);
    routes.add("/users/:name", NamePage);

    const match = routes.find("/users/ada");
    expect(match?.entry.controller).toBe(IdPage);
    expect(match?.params).toEqual({ id: "ada" });
  });

  it("preserves an own __proto__ route parameter on an ordinary object", () => {
    class PageWithProtoParam extends Page {}
    const routes = new RouteBook();
    routes.add("/:__proto__", PageWithProtoParam);

    const params = routes.find("/route-value")?.params;
    expect(params).toBeDefined();
    expect(Object.getPrototypeOf(params)).toBe(Object.prototype);
    expect(Object.hasOwn(params!, "__proto__")).toBe(true);
    expect(params?.__proto__).toBe("route-value");
  });

  it("rejects malformed absolute URLs while preserving parsed query and hash", () => {
    expect(() => toURL("http://[")).toThrow(TypeError);

    const url = toURL("/users/ada?tab=books#details");
    expect(url.path).toBe("/users/ada");
    expect(url.search).toBe("?tab=books");
    expect(url.hash).toBe("#details");
    expect(url.params.get("tab")).toBe("books");
  });
});
