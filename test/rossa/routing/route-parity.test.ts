import { describe, expect, it } from "bun:test";
import { Methods, Rossa, route as httpRoute, type ctx } from "rossa";
import { Page } from "../../../src/yvee/pages/page";
import { RouteBook } from "../../../src/yvee/routing/routes";
import { toURL } from "../../../src/yvee/routing/path";

@httpRoute("/users/:id")
class UserParam extends Methods {
  get({ params }: ctx) { return Response.json({ route: "users-param", params }); }
}
@httpRoute("/users/new")
class UserLiteral extends Methods {
  get() { return Response.json({ route: "users-literal", params: {} }); }
}
@httpRoute("/assets/*")
class AssetStar extends Methods {
  get() { return Response.json({ route: "asset-star", params: {} }); }
}
@httpRoute("/café")
class UnicodeRaw extends Methods {
  get() { return Response.json({ route: "unicode-raw", params: {} }); }
}
@httpRoute("/caf%C3%A9")
class UnicodeEncoded extends Methods {
  get() { return Response.json({ route: "unicode-encoded", params: {} }); }
}
@httpRoute("/object/:__proto__")
class ProtoParam extends Methods {
  get({ params }: ctx) {
    return Response.json({
      route: "proto",
      params,
      hasOwnCapture: Object.hasOwn(params, "__proto__"),
      ordinaryPrototype: Object.getPrototypeOf(params) === Object.prototype,
    });
  }
}
@httpRoute("/")
class RootRoute extends Methods {
  get() { return Response.json({ route: "root", params: {} }); }
}
@httpRoute("/groups/new")
class GroupLiteral extends Methods {
  get() { return Response.json({ route: "group-literal", params: {} }); }
}
@httpRoute("/groups/:id")
class GroupParam extends Methods {
  get({ params }: ctx) { return Response.json({ route: "group-param", params }); }
}

class UserParamPage extends Page {}
class UserLiteralPage extends Page {}
class AssetStarPage extends Page {}
class UnicodeRawPage extends Page {}
class UnicodeEncodedPage extends Page {}
class ProtoParamPage extends Page {}
class RootRoutePage extends Page {}
class GroupLiteralPage extends Page {}
class GroupParamPage extends Page {}

const paths = ["/users/:id", "/users/new", "/assets/*", "/café", "/caf%C3%A9", "/object/:__proto__", "/", "/groups/new", "/groups/:id"];
const yvee = new RouteBook();
[yvee.add(paths[0]!, UserParamPage), yvee.add(paths[1]!, UserLiteralPage),
 yvee.add(paths[2]!, AssetStarPage), yvee.add(paths[3]!, UnicodeRawPage),
 yvee.add(paths[4]!, UnicodeEncodedPage), yvee.add(paths[5]!, ProtoParamPage), yvee.add(paths[6]!, RootRoutePage),
 yvee.add(paths[7]!, GroupLiteralPage), yvee.add(paths[8]!, GroupParamPage)];
const host = new Rossa();
host.register(UserParam, UserLiteral, AssetStar, UnicodeRaw, UnicodeEncoded, ProtoParam, RootRoute, GroupLiteral, GroupParam);

const expectedIds = new Map<Function, string>([
  [UserParamPage, "users-param"], [UserLiteralPage, "users-literal"],
  [AssetStarPage, "asset-star"], [UnicodeRawPage, "unicode-raw"],
  [UnicodeEncodedPage, "unicode-encoded"], [ProtoParamPage, "proto"],
  [RootRoutePage, "root"],
  [GroupLiteralPage, "group-literal"], [GroupParamPage, "group-param"],
]);

const cases = [
  ["/users/new", "users-param", { id: "new" }],
  ["/users/A%2fb", "users-param", { id: "A%2fb" }],
  ["/users/A%ZZ", "users-param", { id: "A%ZZ" }],
  ["/users/A%", "users-param", { id: "A%" }],
  ["/users/%E9%9B%AA", "users-param", { id: "%E9%9B%AA" }],
  ["/users/one/two", undefined, undefined],
  ["/users/upper", "users-param", { id: "upper" }],
  ["/users/upper/", "users-param", { id: "upper" }],
  ["/users/upper//", "users-param", { id: "upper" }],
  ["/users/upper///", undefined, undefined],
  ["/users//upper", undefined, undefined],
  ["/assets/*", "asset-star", {}],
  ["/assets/logo.svg", undefined, undefined],
  ["/Users/new", undefined, undefined],
  ["/groups/new", "group-literal", {}],
  ["/groups/member", "group-param", { id: "member" }],
  ["/", "root", {}],
  ["//", "root", {}],
  ["///", "root", {}],
  ["////", undefined, undefined],
  ["/café", "unicode-encoded", {}],
  ["/caf%C3%A9", "unicode-encoded", {}],
  ["/object/value", "proto", { __proto__: "value" }],
] as const;

describe("Yvee route matching parity with installed Rossa 0.2.1", () => {
  for (const [path, expectedRoute] of cases) {
    it(`selects the same route for ${path}`, async () => {
      const request = new Request(`https://parity.example.test${path}?ignored=1`);
      const match = yvee.find(toURL(request.url).path);
      const response = await host.test(request);
      const result = response.status === 200 ? await response.json() as {
        route: string;
        params: Record<string, string>;
        hasOwnCapture?: boolean;
        ordinaryPrototype?: boolean;
      } : undefined;
      expect(result?.route).toBe(expectedRoute);
      expect(expectedIds.get(match?.entry.controller as Function)).toBe(expectedRoute);
      if (match && result) {
        if (path === "/object/value") {
          // Rossa 0.2.1 preserves this special-name capture on a plain object.
          expect(Object.entries(result.params)).toEqual([["__proto__", "value"]]);
          expect(Object.hasOwn(result.params, "__proto__")).toBe(true);
          expect(Object.getPrototypeOf(result.params)).toBe(Object.prototype);
          expect(result.hasOwnCapture).toBe(true);
          expect(result.ordinaryPrototype).toBe(true);
          expect(Object.entries(match.params)).toEqual([["__proto__", "value"]]);
          expect(Object.hasOwn(match.params, "__proto__")).toBe(true);
          expect(Object.getPrototypeOf(match.params)).toBe(Object.prototype);
        } else {
          expect(match.params).toEqual(result.params);
        }
      }
    });
  }
});

for (const base of ["/journal"] as const) {
  describe(`mounted home route boundary at ${base}`, () => {
    class MountedHome extends Methods { get() { return Response.json({ route: "home", params: {} }); } }
    class MountedArticle extends Methods {
      get({ req }: ctx) { return Response.json({ route: "article", params: req.params }); }
    }
    @httpRoute("/") class DecoratedHome extends MountedHome {}
    @httpRoute("/articles/:slug") class DecoratedArticle extends MountedArticle {}
    const mounted = new Rossa({ basePath: base });
    mounted.register(DecoratedHome, DecoratedArticle);
    const mountedYvee = new RouteBook(base);
    mountedYvee.add("/", class extends Page {});
    mountedYvee.add("/articles/:slug", class extends Page {});
    for (const [path, matchExpected] of [["/journal/", true], ["/journal//", true], ["/journal///", false], ["/journal/articles/post", true], ["/journal/articles/post///", false]] as const) {
      it(`matches ${path} consistently`, async () => {
        const match = mountedYvee.find(path);
        const response = await mounted.test(new Request(`https://parity.example.test${path}`));
        expect(response.status === 200).toBe(matchExpected);
        expect(Boolean(match)).toBe(matchExpected);
      });
    }
  });
}
