import { afterEach, describe, expect, it } from "bun:test";
import { requestJSON } from "../../src/yvee/platform/request";

const previousDocument = Object.getOwnPropertyDescriptor(globalThis, "document");

function installDocument(options: { cookie?: string; meta?: string; origin?: string | null; baseURI?: string } = {}) {
  const { cookie = "", meta, origin = "https://app.test", baseURI = origin ? `${origin}/` : undefined } = options;
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: {
      cookie,
      baseURI,
      location: origin === null ? undefined : { origin },
      querySelector(selector: string) {
        return selector === 'meta[name="csrf-token"]' && meta !== undefined
          ? { getAttribute: (name: string) => (name === "content" ? meta : null) }
          : null;
      },
    },
  });
}

function json(value: unknown, status = 200, statusText = ""): Response {
  return new Response(JSON.stringify(value), {
    status,
    statusText,
    headers: { "content-type": "application/json" },
  });
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

interface Recorded {
  input: RequestInfo | URL;
  init?: RequestInit | undefined;
}

function recorder(handler: (record: Recorded) => Response) {
  const calls: Recorded[] = [];
  const transport = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const record = { input, init };
    calls.push(record);
    return handler(record);
  }) as typeof globalThis.fetch;
  return { calls, transport };
}

afterEach(() => {
  if (previousDocument) Object.defineProperty(globalThis, "document", previousDocument);
  else Reflect.deleteProperty(globalThis, "document");
});

describe("requestJSON csrf", () => {
  it("attaches the cookie token to the header and JSON body", async () => {
    installDocument({ cookie: "theme=dark; csrf_token=abc%20123" });
    const { calls, transport } = recorder(() => json({ ok: true }));

    const result = await requestJSON("/api", {
      method: "POST",
      body: JSON.stringify({ title: "Draft" }),
      validate: isObject,
      csrf: true,
      fetch: transport,
    });

    expect(result).toEqual({ ok: true });
    const init = calls[0]?.init;
    const headers = new Headers(init?.headers);
    expect(headers.get("x-csrf-token")).toBe("abc 123");
    expect(headers.get("content-type")).toBe("application/json");
    expect(JSON.parse(String(init?.body))).toEqual({ title: "Draft", csrfToken: "abc 123" });
  });

  it("reads the cookie when the document stub has no meta lookup", async () => {
    Object.defineProperty(globalThis, "document", { configurable: true, value: { cookie: "csrf_token=stub", location: { origin: "https://app.test" } } });
    const { calls, transport } = recorder(() => json({ ok: true }));

    await requestJSON("/api", { method: "POST", body: "{}", validate: isObject, csrf: true, fetch: transport });

    expect(new Headers(calls[0]?.init?.headers).get("x-csrf-token")).toBe("stub");
  });

  it("prefers the cookie over the meta tag", async () => {
    installDocument({ cookie: "csrf_token=cookie", meta: "meta" });
    const { calls, transport } = recorder(() => json({ ok: true }));

    await requestJSON("/api", { method: "POST", body: "{}", validate: isObject, csrf: true, fetch: transport });

    expect(new Headers(calls[0]?.init?.headers).get("x-csrf-token")).toBe("cookie");
  });

  it("reads the meta tag when the cookie is absent", async () => {
    installDocument({ meta: "meta-token" });
    const { calls, transport } = recorder(() => json({ ok: true }));

    await requestJSON("/api", { method: "POST", body: "{}", validate: isObject, csrf: true, fetch: transport });

    expect(new Headers(calls[0]?.init?.headers).get("x-csrf-token")).toBe("meta-token");
    expect(JSON.parse(String(calls[0]?.init?.body))).toEqual({ csrfToken: "meta-token" });
  });

  it("honors custom header and field names", async () => {
    installDocument({ cookie: "csrf_token=abc" });
    const { calls, transport } = recorder(() => json({ ok: true }));

    await requestJSON("/api", {
      method: "POST",
      body: JSON.stringify({ title: "x" }),
      validate: isObject,
      csrf: { header: "x-xsrf-token", field: "_token" },
      fetch: transport,
    });

    const headers = new Headers(calls[0]?.init?.headers);
    expect(headers.get("x-xsrf-token")).toBe("abc");
    expect(headers.get("x-csrf-token")).toBeNull();
    expect(JSON.parse(String(calls[0]?.init?.body))).toEqual({ title: "x", _token: "abc" });
  });

  it("serializes a custom __proto__ field as an own JSON property", async () => {
    installDocument({ cookie: "csrf_token=abc" });
    const { calls, transport } = recorder(() => json({ ok: true }));

    await requestJSON("/api", {
      method: "POST",
      body: JSON.stringify({ title: "x" }),
      validate: isObject,
      csrf: { field: "__proto__" },
      fetch: transport,
    });

    const body = JSON.parse(String(calls[0]?.init?.body));
    expect(Object.hasOwn(body, "__proto__")).toBe(true);
    expect(body.__proto__).toBe("abc");
    expect(Object.getPrototypeOf(body)).toBe(Object.prototype);
  });

  it("keeps an existing body field", async () => {
    installDocument({ cookie: "csrf_token=cookie" });
    const { calls, transport } = recorder(() => json({ ok: true }));

    await requestJSON("/api", {
      method: "POST",
      body: JSON.stringify({ csrfToken: "caller", title: "x" }),
      validate: isObject,
      csrf: true,
      fetch: transport,
    });

    expect(new Headers(calls[0]?.init?.headers).get("x-csrf-token")).toBe("cookie");
    expect(JSON.parse(String(calls[0]?.init?.body))).toEqual({ csrfToken: "caller", title: "x" });
  });

  it("mints once from the endpoint and caches the token", async () => {
    installDocument();
    const { calls, transport } = recorder(({ input }) =>
      String(input) === "https://app.test/mint-once" ? json({ csrfToken: "minted" }) : json({ ok: true }));

    await requestJSON("/first", { method: "POST", body: "{}", validate: isObject, csrf: { endpoint: "/mint-once" }, fetch: transport });
    await requestJSON("/second", { method: "POST", body: "{}", validate: isObject, csrf: { endpoint: "/mint-once" }, fetch: transport });

    const mints = calls.filter((call) => String(call.input) === "https://app.test/mint-once");
    expect(mints).toHaveLength(1);
    expect(mints[0]?.init?.method).toBe("GET");
    expect(new Headers(calls[1]?.init?.headers).get("x-csrf-token")).toBe("minted");
    expect(new Headers(calls[2]?.init?.headers).get("x-csrf-token")).toBe("minted");
  });

  it("allows same-origin browser requests by default", async () => {
    installDocument({ cookie: "csrf_token=browser" });
    const { calls, transport } = recorder(() => json({ ok: true }));

    await requestJSON("https://app.test/api", { method: "POST", body: "{}", validate: isObject, csrf: { endpoint: false }, fetch: transport });
    expect(calls).toHaveLength(1);
  });

  it("allows explicitly listed cross-origin requests and mint endpoints", async () => {
    installDocument();
    const { calls, transport } = recorder(({ input }) =>
      String(input) === "https://mint.test/csrf" ? json({ token: "cross-origin" }) : json({ ok: true }));

    await requestJSON("https://api.test/records", {
      method: "POST", body: "{}", validate: isObject,
      csrf: { endpoint: "https://mint.test/csrf", allowedOrigins: ["https://api.test", "https://mint.test/"] },
      fetch: transport,
    });

    expect(calls.map((call) => String(call.input))).toEqual(["https://mint.test/csrf", "https://api.test/records"]);
    expect(new Headers(calls[1]?.init?.headers).get("x-csrf-token")).toBe("cross-origin");
  });

  it("rejects blocked request and mint origins before token lookup or fetch", async () => {
    let cookieReads = 0;
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: { location: { origin: "https://app.test" }, get cookie() { cookieReads++; return "csrf_token=present"; } },
    });
    const { calls, transport } = recorder(() => json({ ok: true }));

    await expect(requestJSON("https://blocked.test/api", {
      method: "POST", body: "{}", validate: isObject, csrf: true, fetch: transport,
    })).rejects.toThrow(/request origin/);
    await expect(requestJSON("/api", {
      method: "POST", body: "{}", validate: isObject,
      csrf: { endpoint: "https://blocked.test/csrf" }, fetch: transport,
    })).rejects.toThrow(/token endpoint origin/);
    expect(cookieReads).toBe(0);
    expect(calls).toHaveLength(0);
  });

  it("requires absolute allowlisted request and mint URLs without a reliable browser origin", async () => {
    installDocument({ origin: null, cookie: "csrf_token=available" });
    const { calls, transport } = recorder(() => json({ ok: true }));
    const allow = { allowedOrigins: ["https://api.test"], endpoint: false as const };

    await expect(requestJSON("/api", { method: "POST", body: "{}", validate: isObject, csrf: allow, fetch: transport })).rejects.toThrow(TypeError);
    await expect(requestJSON("https://api.test/api", { method: "POST", body: "{}", validate: isObject, csrf: true, fetch: transport })).rejects.toThrow(TypeError);
    await requestJSON("https://api.test/api", { method: "POST", body: "{}", validate: isObject, csrf: allow, fetch: transport });
    await expect(requestJSON("https://api.test/api", {
      method: "POST", body: "{}", validate: isObject,
      csrf: { allowedOrigins: ["https://api.test"] }, fetch: transport,
    })).rejects.toThrow(/token endpoints must be valid absolute URLs/);
    expect(calls).toHaveLength(1);

    installDocument({ origin: null });
    const explicitTransport = recorder(({ input }) =>
      String(input) === "https://mint.test/csrf" ? json({ token: "explicit-origin" }) : json({ ok: true }));
    await requestJSON("https://api.test/with-mint", {
      method: "POST", body: "{}", validate: isObject,
      csrf: { endpoint: "https://mint.test/csrf", allowedOrigins: ["https://api.test", "https://mint.test"] },
      fetch: explicitTransport.transport,
    });
    expect(explicitTransport.calls.map((call) => String(call.input))).toEqual(["https://mint.test/csrf", "https://api.test/with-mint"]);
  });

  it("requires explicit server allowlists for absolute request and mint URLs", async () => {
    Reflect.deleteProperty(globalThis, "document");
    const { calls, transport } = recorder(() => json({ token: "server-token" }));

    await expect(requestJSON("https://api.test/api", {
      method: "POST", body: "{}", validate: isObject, csrf: true, fetch: transport,
    })).rejects.toThrow(/request origin/);
    await expect(requestJSON("https://api.test/api", {
      method: "POST", body: "{}", validate: isObject,
      csrf: { endpoint: "https://mint.test/csrf", allowedOrigins: ["https://api.test"] }, fetch: transport,
    })).rejects.toThrow(/token endpoint origin/);
    await requestJSON("https://api.test/api", {
      method: "POST", body: "{}", validate: isObject,
      csrf: { allowedOrigins: ["https://api.test", "https://mint.test"], endpoint: "https://mint.test/csrf" }, fetch: transport,
    });
    expect(calls.map((call) => String(call.input))).toEqual(["https://mint.test/csrf", "https://api.test/api"]);
  });

  it("rejects malformed and non-origin allowlist entries before token lookup", async () => {
    installDocument({ cookie: "csrf_token=present" });
    const { calls, transport } = recorder(() => json({ ok: true }));
    for (const allowedOrigin of ["not a URL", "https://user:pass@api.test", "https://@api.test", "https://api.test/path", "https://api.test/?x=1", "https://api.test/#fragment", "https://api.test/a/..", "https://api.test/%2e", "https://api.test?", "https://api.test/#", "https://api.test\\path"]) {
      await expect(requestJSON("/api", {
        method: "POST", body: "{}", validate: isObject, csrf: { allowedOrigins: [allowedOrigin] }, fetch: transport,
      })).rejects.toThrow(TypeError);
    }
    expect(calls).toHaveLength(0);
  });

  it("separates cached browser tokens by request origin", async () => {
    installDocument();
    const { calls, transport } = recorder(({ input }) =>
      String(input) === "https://app.test/csrf" ? json({ token: `token-${calls.filter((call) => String(call.input) === "https://app.test/csrf").length}` }) : json({ ok: true }));
    const options = { method: "POST", body: "{}", validate: isObject, fetch: transport } as const;
    const csrf = { allowedOrigins: ["https://one.test", "https://two.test"] } as const;

    await requestJSON("https://one.test/first", { ...options, csrf });
    await requestJSON("https://two.test/second", { ...options, csrf });

    expect(calls.filter((call) => String(call.input) === "https://app.test/csrf")).toHaveLength(2);
    expect(new Headers(calls[1]?.init?.headers).get("x-csrf-token")).toBe("token-1");
    expect(new Headers(calls[3]?.init?.headers).get("x-csrf-token")).toBe("token-2");
  });

  it("does not share cached browser tokens across injected transports", async () => {
    installDocument();
    const first = recorder(({ input }) =>
      String(input) === "https://app.test/mint-owner-isolation" ? json({ token: "first-owner" }) : json({ ok: true }));
    const second = recorder(({ input }) =>
      String(input) === "https://app.test/mint-owner-isolation" ? json({ token: "second-owner" }) : json({ ok: true }));

    await requestJSON("/first-owner", { method: "POST", body: "{}", validate: isObject, csrf: { endpoint: "/mint-owner-isolation" }, fetch: first.transport });
    await requestJSON("/second-owner", { method: "POST", body: "{}", validate: isObject, csrf: { endpoint: "/mint-owner-isolation" }, fetch: second.transport });

    expect(new Headers(first.calls.at(-1)?.init?.headers).get("x-csrf-token")).toBe("first-owner");
    expect(new Headers(second.calls.at(-1)?.init?.headers).get("x-csrf-token")).toBe("second-owner");
  });

  it("mints independently for overlapping server requests", async () => {
    Reflect.deleteProperty(globalThis, "document");
    let token = 0;
    const { calls, transport } = recorder(({ input }) =>
      String(input) === "https://example.test/csrf-owner-isolation"
        ? json({ token: `request-${++token}` })
        : json({ ok: true }));
    const options = {
      method: "POST",
      body: "{}",
      validate: isObject,
      csrf: { endpoint: "https://example.test/csrf-owner-isolation", allowedOrigins: ["https://example.test"] },
      fetch: transport,
    } as const;

    await Promise.all([
      requestJSON("https://example.test/first-request", options),
      requestJSON("https://example.test/second-request", options),
    ]);

    const sent = calls.filter((call) => ["https://example.test/first-request", "https://example.test/second-request"].includes(String(call.input)));
    expect(calls.filter((call) => String(call.input) === "https://example.test/csrf-owner-isolation")).toHaveLength(2);
    expect(new Headers(sent[0]?.init?.headers).get("x-csrf-token")).not.toBe(new Headers(sent[1]?.init?.headers).get("x-csrf-token"));
  });

  it("accepts `token` from the mint response and defaults the endpoint to /csrf", async () => {
    installDocument();
    const { calls, transport } = recorder(({ input }) =>
      String(input) === "https://app.test/csrf" ? json({ token: "default-minted" }) : json({ ok: true }));

    await requestJSON("/api", { method: "POST", body: "{}", validate: isObject, csrf: true, fetch: transport });

    expect(calls[0]?.input).toBe("https://app.test/csrf");
    expect(new Headers(calls[1]?.init?.headers).get("x-csrf-token")).toBe("default-minted");
  });

  it("rejects before sending when no token source is available", async () => {
    installDocument();
    const { calls, transport } = recorder(() => json({ ok: true }));

    await expect(requestJSON("https://example.test/api", {
      method: "POST",
      body: "{}",
      validate: isObject,
      csrf: { endpoint: false, allowedOrigins: ["https://example.test"] },
      fetch: transport,
    })).rejects.toThrow(TypeError);
    expect(calls).toHaveLength(0);
  });

  it("rejects before sending on the server when minting is disabled", async () => {
    Reflect.deleteProperty(globalThis, "document");
    const { calls, transport } = recorder(() => json({ ok: true }));

    await expect(requestJSON("https://example.test/api", {
      method: "POST",
      body: "{}",
      validate: isObject,
      csrf: { endpoint: false, allowedOrigins: ["https://example.test"] },
      fetch: transport,
    })).rejects.toThrow(/CSRF token/);
    expect(calls).toHaveLength(0);
  });

  it("mints on the server from an explicit endpoint", async () => {
    Reflect.deleteProperty(globalThis, "document");
    const { calls, transport } = recorder(({ input }) =>
      String(input) === "https://example.test/csrf" ? json({ csrfToken: "server" }) : json({ ok: true }));

    await requestJSON("https://example.test/api", {
      method: "POST",
      body: "{}",
      validate: isObject,
      csrf: { endpoint: "https://example.test/csrf", allowedOrigins: ["https://example.test"] },
      fetch: transport,
    });

    expect(new Headers(calls[1]?.init?.headers).get("x-csrf-token")).toBe("server");
  });

  it("forwards cancellation to an in-flight token mint and skips the protected request", async () => {
    installDocument();
    const controller = new AbortController();
    const reason = new Error("cancel CSRF mint");
    const endpoint = "/mint-abort-regression";
    const calls: Recorded[] = [];
    let mintSignal: AbortSignal | null | undefined;
    let markMintStarted!: () => void;
    const mintStarted = new Promise<void>((resolve) => { markMintStarted = resolve; });
    const transport = (async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ input, init });
      if (String(input) !== `https://app.test${endpoint}`) return json({ ok: true });
      mintSignal = init?.signal;
      return new Promise<Response>((_resolve, reject) => {
        const signal = init?.signal;
        if (!signal) throw new Error("Mint request did not receive a signal");
        signal.addEventListener("abort", () => reject(signal.reason), { once: true });
        markMintStarted();
      });
    }) as typeof globalThis.fetch;

    const operation = requestJSON("/protected-after-mint", {
      method: "POST",
      body: "{}",
      validate: isObject,
      csrf: { endpoint },
      signal: controller.signal,
      fetch: transport,
    });
    await mintStarted;
    controller.abort(reason);

    await expect(operation).rejects.toBe(reason);
    expect(mintSignal).toBe(controller.signal);
    expect(calls.filter((call) => String(call.input) === "https://app.test/protected-after-mint")).toHaveLength(0);
  });

  it("checks and sends both URLs resolved against the document base", async () => {
    installDocument({ baseURI: "https://other.test/base/" });
    const { calls, transport } = recorder(({ input }) =>
      String(input) === "https://other.test/base/mint" ? json({ token: "base-token" }) : json({ ok: true }));
    await expect(requestJSON("submit", {
      method: "POST", body: "{}", validate: isObject,
      csrf: { endpoint: "mint" }, fetch: transport,
    })).rejects.toThrow(/request origin/);
    await expect(requestJSON("https://app.test/submit", {
      method: "POST", body: "{}", validate: isObject,
      csrf: { endpoint: "mint" }, fetch: transport,
    })).rejects.toThrow(/token endpoint origin/);
    expect(calls).toHaveLength(0);
    await requestJSON("submit", {
      method: "POST", body: "{}", validate: isObject,
      csrf: { endpoint: "mint", allowedOrigins: ["https://other.test"] }, fetch: transport,
    });
    expect(calls.map((call) => String(call.input))).toEqual(["https://other.test/base/mint", "https://other.test/base/submit"]);
    expect(new Headers(calls[1]?.init?.headers).get("x-csrf-token")).toBe("base-token");
  });

  it("rejects request and mint redirects without following them", async () => {
    installDocument({ cookie: "csrf_token=secret" });
    const redirected = recorder(() => new Response(null, { status: 307, headers: { location: "https://evil.test/" } }));
    await expect(requestJSON("/submit", { method: "POST", body: "{}", validate: isObject, csrf: true, fetch: redirected.transport, redirect: "follow" })).rejects.toThrow(/redirect/);
    expect(redirected.calls).toHaveLength(1);
    expect(redirected.calls[0]?.init?.redirect).toBe("manual");

    installDocument();
    const mintRedirect = recorder(() => new Response(null, { status: 302, headers: { location: "https://evil.test/" } }));
    await expect(requestJSON("/submit", { method: "POST", body: "{}", validate: isObject, csrf: { endpoint: "/redirect-mint" }, fetch: mintRedirect.transport })).rejects.toThrow(/redirect/);
    expect(mintRedirect.calls).toHaveLength(1);
    expect(mintRedirect.calls[0]?.init?.redirect).toBe("manual");

    const opaque = recorder(() => ({ type: "opaqueredirect", status: 0 } as Response));
    await expect(requestJSON("/submit", { method: "POST", validate: isObject, csrf: { endpoint: "/opaque-mint" }, fetch: opaque.transport })).rejects.toThrow(/redirect/);
    expect(opaque.calls).toHaveLength(1);
  });

  it("rejects responses reporting unapproved final origins", async () => {
    installDocument({ cookie: "csrf_token=secret" });
    const response = json({ ok: true });
    Object.defineProperty(response, "url", { value: "https://evil.test/" });
    const { calls, transport } = recorder(() => response);
    await expect(requestJSON("/submit", { method: "POST", validate: isObject, csrf: true, fetch: transport })).rejects.toThrow(/response origin/);
    expect(calls).toHaveLength(1);

    installDocument();
    const mintResponse = json({ token: "unsafe" });
    Object.defineProperty(mintResponse, "url", { value: "https://evil.test/" });
    const mint = recorder(() => mintResponse);
    await expect(requestJSON("/submit", { method: "POST", validate: isObject, csrf: { endpoint: "/final-url-mint" }, fetch: mint.transport })).rejects.toThrow(/response origin/);
    expect(mint.calls).toHaveLength(1);
  });

  it("leaves non-CSRF requests untouched", async () => {
    installDocument({ cookie: "csrf_token=abc" });
    const { calls, transport } = recorder(() => json({ ok: true }));

    await requestJSON("/api", { method: "POST", body: JSON.stringify({ a: 1 }), validate: isObject, fetch: transport });

    const headers = new Headers(calls[0]?.init?.headers);
    expect(headers.get("x-csrf-token")).toBeNull();
    expect(calls[0]?.init?.body).toBe(JSON.stringify({ a: 1 }));
    expect(calls[0]?.init?.redirect).toBeUndefined();
  });
});
