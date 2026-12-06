import { describe, expect, it } from "bun:test";
import { Page, Yvee, route } from "../../src/yvee";
import {
  buildReturnTo,
  checkGuards,
  readReturnTo,
  type GuardContextInput,
} from "../../src/yvee/guards";
import { toURL } from "../../src/yvee/routing/path";

const context = (path: string): GuardContextInput => ({
  app: {},
  page: {},
  data: {},
  params: {},
  url: toURL(path),
  signal: new AbortController().signal,
});

describe("guard returnTo", () => {
  it("appends the rejected request URL to the redirect target", async () => {
    const decision = await checkGuards(
      [() => ({ kind: "redirect" as const, to: "/login", returnTo: true })],
      context("/account"),
    );

    expect(decision).toEqual({ kind: "redirect", to: "/login?returnTo=%2Faccount" });
  });

  it("preserves the rejected search and hash", async () => {
    const decision = await checkGuards(
      [() => ({ kind: "redirect" as const, to: "/login", returnTo: true })],
      context("/account?tab=billing#invoices"),
    );

    expect(decision).toEqual({
      kind: "redirect",
      to: `/login?returnTo=${encodeURIComponent("/account?tab=billing#invoices")}`,
    });
    if (decision.kind === "redirect") {
      expect(readReturnTo(decision.to)).toBe("/account?tab=billing#invoices");
    }
  });

  it("accepts an explicit string value and keeps the target query and hash", async () => {
    const decision = await checkGuards(
      [() => ({ kind: "redirect" as const, to: "/login?mode=signin#form", returnTo: "/account?tab=profile" })],
      context("/ignored"),
    );

    expect(decision).toEqual({
      kind: "redirect",
      to: `/login?mode=signin&returnTo=${encodeURIComponent("/account?tab=profile")}#form`,
    });
    if (decision.kind === "redirect") {
      expect(readReturnTo(decision.to)).toBe("/account?tab=profile");
    }
  });

  it("keeps bare redirects byte-for-byte when returnTo is omitted", async () => {
    const bare = { kind: "redirect" as const, to: "/login", replace: true };
    const decision = await checkGuards([() => bare], context("/account"));

    expect(decision).toBe(bare);
    expect(decision).toEqual({ kind: "redirect", to: "/login", replace: true });
  });

  it("does not append when returnTo is false", async () => {
    const bare = { kind: "redirect" as const, to: "/login", returnTo: false };
    const decision = await checkGuards([() => bare], context("/account"));

    expect(decision).toBe(bare);
  });

  it("builds and reads returnTo targets round-trip", () => {
    const target = buildReturnTo(toURL("/account?tab=billing#invoices"), "/login");
    expect(target).toBe(`/login?returnTo=${encodeURIComponent("/account?tab=billing#invoices")}`);
    expect(readReturnTo(target)).toBe("/account?tab=billing#invoices");
    expect(readReturnTo(buildReturnTo(toURL("/"), "/login"))).toBe("/");
  });

  it("accepts structurally parsed URLs and rejects malformed JavaScript inputs", () => {
    const structural = { path: "/account%20name", search: "?tab=1", hash: "#section", params: new URLSearchParams("tab=1") };
    expect(buildReturnTo(structural, "/login?mode=signin#form"))
      .toBe(`/login?mode=signin&returnTo=${encodeURIComponent("/account%20name?tab=1#section")}#form`);

    const malformed: unknown[] = ["/account", null, undefined, {},
      { path: "/account", search: "" },
      { path: "/account", search: 1, hash: "" },
      { path: null, search: "", hash: "" }];
    for (const value of malformed) {
      expect(() => buildReturnTo(value as Parameters<typeof buildReturnTo>[0], "/login"))
        .toThrow(TypeError);
      expect(() => buildReturnTo(value as Parameters<typeof buildReturnTo>[0], "/login"))
        .toThrow(/buildReturnTo.*YveeURL/);
    }
  });

  it("appends to an existing query even when it ends with an ampersand", () => {
    expect(buildReturnTo(toURL("/account"), "/login?next=1&"))
      .toBe("/login?next=1&returnTo=%2Faccount");
  });

  it("reads returnTo from strings, URL and YveeURL", () => {
    expect(readReturnTo("/login?returnTo=%2Faccount")).toBe("/account");
    expect(readReturnTo("https://example.test/login?next=1&returnTo=%2Faccount%3Ftab%3D1")).toBe("/account?tab=1");
    expect(readReturnTo(new URL("https://example.test/login?returnTo=%2Faccount"))).toBe("/account");
    expect(readReturnTo(toURL("/login?returnTo=%2Faccount"))).toBe("/account");
  });

  it("does not read query-like text inside a URL fragment", () => {
    const target = "/login#section?returnTo=%2Faccount";
    expect(readReturnTo(target)).toBeUndefined();
    expect(readReturnTo(new URL(`https://example.test${target}`))).toBeUndefined();
    expect(readReturnTo(toURL(target))).toBeUndefined();
  });

  it("returns only safe single-slash in-app paths and preserves query and hash", () => {
    for (const target of ["/account", "/account?tab=billing#invoices", "/account?x=a+b#part-1", "/%2Fprivate?next=a%2Fb#part", "/account%2Fprivate?x=1#part"]) {
      const redirect = buildReturnTo(toURL(target), "/login");
      for (const input of [redirect, new URL(redirect, "https://example.test"), toURL(redirect)]) {
        const destination = readReturnTo(input);
        expect(destination).toBe(target);
        const navigation = new URL(destination!, "https://example.test");
        expect(navigation.origin).toBe("https://example.test");
        expect(`${navigation.pathname}${navigation.search}${navigation.hash}`).toBe(target);
      }
    }
  });

  it("rejects external, ambiguous, controlled and malformed returnTo values", () => {
    const unsafe = [
      "https://example.test/path", "javascript:alert(1)", "//example.test/path", "///example.test/path",
      "\\\\example.test\\path", "/\\example.test", "/account\\admin", "/account\nadmin", "/account\u0000admin",
      "/%5Cexample.test/path", "/account%0Aadmin", "/account%ZZ", "/account%E0%A4%A",
    ];
    for (const target of unsafe) {
      const encoded = encodeURIComponent(target);
      expect(readReturnTo(`/login?returnTo=${encoded}`), target).toBeUndefined();
      expect(readReturnTo(new URL(`https://example.test/login?returnTo=${encoded}`)), target).toBeUndefined();
      expect(readReturnTo(toURL(`/login?returnTo=${encoded}`)), target).toBeUndefined();
    }
    expect(readReturnTo("/login?returnTo=%2Faccount%ZZ")).toBeUndefined();
    expect(readReturnTo("/login?returnTo=%2Faccount%E0%A4%A")).toBeUndefined();
  });

  it("returns undefined when no returnTo parameter exists", () => {
    expect(readReturnTo("/login")).toBeUndefined();
    expect(readReturnTo("/login?next=%2Faccount")).toBeUndefined();
    expect(readReturnTo(new URL("https://example.test/login"))).toBeUndefined();
    expect(readReturnTo(toURL("/login"))).toBeUndefined();
  });

  it("follows the annotated redirect during server rendering", async () => {
    class AccountPage extends Page {
      override body() { return "Account"; }
    }
    class LoginPage extends Page {
      override body() { return `Login returnTo=${readReturnTo(this.url) ?? "none"}`; }
    }

    const app = new Yvee({ history: false });
    app.register(route("/account")(AccountPage), route("/login")(LoginPage));
    app.use(({ url }) => url.path === "/account"
      ? { kind: "redirect" as const, to: "/login", returnTo: true }
      : { kind: "allow" as const });

    const result = await app.server().withStatus({ url: "/account?tab=1" });
    expect(result.status).toBe(200);
    expect(result.html).toContain("Login returnTo=/account?tab=1");
  });

  it("follows adversarial guard redirect targets only as in-app paths", async () => {
    const cases = [
      { to: "https://outside.test/account?tab=1#details", expected: "/account?tab=1#details" },
      { to: "//outside.test/account?tab=2", expected: "/account?tab=2" },
      { to: "javascript:account", expected: "/account" },
      { to: "/account\n?tab=3", expected: "/account?tab=3" },
      { to: "/account?next=%ZZ", expected: "/account?next=%ZZ" },
    ];

    for (const { to, expected } of cases) {
      class StartPage extends Page {}
      class DestinationPage extends Page {
        override body() { return `destination:${this.url.path}${this.url.search}${this.url.hash}`; }
      }
      const destination = toURL(to);
      const app = new Yvee({ history: false });
      app.register(route("/start")(StartPage), route(destination.path)(DestinationPage));
      app.use(({ url }) => url.path === "/start"
        ? { kind: "redirect" as const, to }
        : { kind: "allow" as const });

      const result = await app.server().withStatus({ url: "/start" });
      expect(result.status, to).toBe(200);
      expect(result.html, to).toContain(`destination:${expected}`);
    }
  });
});
