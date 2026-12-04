import { describe, expect, it } from "bun:test";
import { RouteBook, type RouteMatch, type Transport } from "../../src/yvee/routing/routes";

const ROUTE_SEED = 0x7a113eed;

interface RouteCase {
  declaration: string;
  segments: string[];
  names: string[];
  transport: Transport;
  controller: new () => object;
}

function random(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 0x1_0000_0000;
  };
}

function context(seed: number, index: number, action: string): string {
  return `seed=0x${seed.toString(16)} case=${index} action=${action}`;
}

function normalize(input: string): string {
  const raw = input.split(/[?#]/, 1)[0] || "/";
  const absolute = raw.startsWith("/") ? raw : `/${raw}`;
  return absolute.length > 1 && absolute.endsWith("/") ? absolute.slice(0, -1) : absolute;
}

function referenceFind(
  routes: readonly RouteCase[],
  path: string,
  transport: Transport,
): { controller: RouteCase["controller"]; params: Record<string, string>; declaration: string } | undefined {
  const candidate = normalize(path);
  const candidateSegments = candidate === "/" ? [] : candidate.slice(1).split("/");

  for (const route of routes) {
    // Route declarations are relative to the configured `/app/v1` base.
    const expectedSegments = ["app", "v1", ...route.segments];
    if (route.transport !== transport || expectedSegments.length !== candidateSegments.length) continue;
    const params: Record<string, string> = {};
    let matches = true;
    for (let i = 0; i < expectedSegments.length; i++) {
      const expected = expectedSegments[i]!;
      const actual = candidateSegments[i]!;
      if (expected.startsWith(":")) {
        if (actual.length === 0) { matches = false; break; }
        params[expected.slice(1)] = actual;
      } else if (expected !== actual) {
        matches = false;
        break;
      }
    }
    if (matches) return { controller: route.controller, params, declaration: `/app/v1${route.declaration}` };
  }

  return undefined;
}

function sameResult(actual: RouteMatch<unknown> | undefined, expected: ReturnType<typeof referenceFind>) {
  if (!expected) return actual === undefined;
  return actual?.entry.controller === expected.controller
    && actual.entry.path === expected.declaration
    && JSON.stringify(actual.params) === JSON.stringify(expected.params);
}

describe("seeded route matching invariants", () => {
  it("matches generated declarations and candidates against an independent segment evaluator", () => {
    const seed = ROUTE_SEED;
    const nextRandom = random(seed);
    const base = "/app/v1";
    const literals = ["users", "teams", "files", "reports", "settings", "archive"];
    const routes: RouteCase[] = [];
    const declarations = new Set<string>();

    while (routes.length < 18) {
      const depth = 1 + Math.floor(nextRandom() * 3);
      const segments: string[] = [];
      const names: string[] = [];
      for (let position = 0; position < depth; position++) {
        if (nextRandom() < 0.44) {
          const name = `p${routes.length}_${position}`;
          segments.push(`:${name}`);
          names.push(name);
        } else {
          segments.push(literals[Math.floor(nextRandom() * literals.length)]!);
        }
      }
      const declaration = `/${segments.join("/")}`;
      if (declarations.has(declaration)) continue;
      declarations.add(declaration);
      class GeneratedPage {}
      routes.push({ declaration, segments, names, transport: "page", controller: GeneratedPage });
    }

    // Two same-shape patterns intentionally overlap. The first registration wins.
    class FirstUserPage {}
    class SecondUserPage {}
    routes.unshift(
      { declaration: "/users/:id", segments: ["users", ":id"], names: ["id"], transport: "page", controller: FirstUserPage },
      { declaration: "/users/:slug", segments: ["users", ":slug"], names: ["slug"], transport: "page", controller: SecondUserPage },
    );

    // The same declaration can be registered independently on another transport.
    class UserSocket {}
    routes.push({ declaration: "/users/:id", segments: ["users", ":id"], names: ["id"], transport: "socket", controller: UserSocket });

    const book = new RouteBook<unknown>("/app//v1/");
    for (const route of routes) book.add(route.declaration, route.controller, route.transport);

    const candidates: { path: string; transport: Transport; action: string }[] = [];
    for (const [routeIndex, route] of routes.entries()) {
      const concrete = route.segments.map(segment => segment.startsWith(":")
        ? encodeURIComponent(`value ${routeIndex}-${segment.slice(1)}`)
        : segment);
      const path = `${base}/${concrete.join("/")}`;
      candidates.push({ path: `${path}/?tab=seed#detail`, transport: route.transport, action: `positive ${route.declaration} with URL suffix` });
      candidates.push({ path: `${path}/extra`, transport: route.transport, action: `extra segment after ${route.declaration}` });

      const changed = [...concrete];
      const literalPosition = route.segments.findIndex(segment => !segment.startsWith(":"));
      if (literalPosition >= 0) changed[literalPosition] = `${changed[literalPosition]}-other`;
      else changed[0] = "outside-base-route";
      candidates.push({ path: `${base}/${changed.join("/")}`, transport: route.transport, action: `changed segment for ${route.declaration}` });
    }
    candidates.push({ path: "/users/value-outside-base", transport: "page", action: "same route shape outside base path" });
    candidates.push({ path: `${base}/socket-only-no-match`, transport: "socket", action: "unregistered socket path" });

    for (const [index, candidate] of candidates.entries()) {
      const expected = referenceFind(routes, candidate.path, candidate.transport);
      const actual = book.find(candidate.path, candidate.transport);
      try {
        expect(sameResult(actual, expected)).toBe(true);
        if (expected) {
          expect(actual?.entry.controller).toBe(expected.controller);
          expect(actual?.params).toEqual(expected.params);
          expect(actual?.entry.path).toBe(expected.declaration);
        }
      } catch (error) {
        throw new Error(`Route matching mismatch (${context(seed, index, candidate.action)} path=${candidate.path} transport=${candidate.transport}): ${String(error)}`, { cause: error });
      }
    }
  });
});
