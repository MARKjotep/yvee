import { describe, expect, it } from "bun:test";
import { requestForm } from "../../src/yvee/platform/request";

function json(value: unknown, status = 200, statusText = ""): Response {
  return new Response(JSON.stringify(value), {
    status,
    statusText,
    headers: { "content-type": "application/json" },
  });
}

describe("requestForm", () => {
  it("returns the parsed JSON body on success", async () => {
    let body: BodyInit | null | undefined;
    const fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      body = init?.body;
      return json({ id: 7 }, 201, "Created");
    }) as unknown as typeof globalThis.fetch;

    const result = await requestForm<{ id: number }>("/items", { data: { title: "New" }, fetch });

    expect(result).toEqual({ ok: true, status: 201, data: { id: 7 } });
    expect(JSON.parse(String(body))).toEqual({ title: "New" });
  });

  it("reports an HTTP error body message", async () => {
    const fetch = (async () => json({ error: "Title is required" }, 400, "Bad Request")) as unknown as typeof globalThis.fetch;

    const result = await requestForm("/items", { data: {}, fetch });

    expect(result).toEqual({ ok: false, status: 400, error: "Title is required" });
  });

  it("adds safe diagnostics only when opted in and preserves the default result shape", async () => {
    const fetch = (async () => new Response("private server body", { status: 422, statusText: "Unprocessable Entity" })) as unknown as typeof globalThis.fetch;
    const plain = await requestForm("/items?secret=abc", { data: {}, fetch });
    expect(plain).toEqual({ ok: false, status: 422, error: "HTTP 422 Unprocessable Entity" });
    const diagnosed = await requestForm("/items?secret=abc", { data: {}, fetch, diagnostics: true });
    expect(diagnosed).toEqual({
      ok: false,
      status: 422,
      error: "HTTP 422 Unprocessable Entity",
      diagnostic: { kind: "http", status: 422 },
    });
    expect(JSON.stringify(diagnosed.diagnostic)).not.toContain("secret");
    expect(JSON.stringify(diagnosed.diagnostic)).not.toContain("private");
  });

  it("classifies form network, parse, validation and cancellation failures", async () => {
    const network = await requestForm("/items", {
      data: {}, diagnostics: true,
      fetch: (async () => { throw new TypeError("private network detail"); }) as unknown as typeof globalThis.fetch,
    });
    expect(network.diagnostic).toEqual({ kind: "network" });

    const parse = await requestForm("/items", {
      data: {}, diagnostics: true,
      fetch: (async () => new Response("not json", { status: 200 })) as unknown as typeof globalThis.fetch,
    });
    expect(parse.diagnostic).toEqual({ kind: "parse" });

    const validation = await requestForm("/items", {
      data: {}, diagnostics: true,
      fetch: (async () => json({ id: "wrong" })) as unknown as typeof globalThis.fetch,
      validate: (value): value is { id: number } => typeof value === "object" && value !== null && typeof (value as { id?: unknown }).id === "number",
    });
    expect(validation.diagnostic).toEqual({ kind: "validation" });
    expect(validation.diagnostic).not.toHaveProperty("status");

    const controller = new AbortController();
    controller.abort(new Error("caller stopped"));
    const cancelled = await requestForm("/items", { data: {}, diagnostics: true, signal: controller.signal });
    expect(cancelled.diagnostic).toEqual({ kind: "cancelled" });
  });

  it("does not report a CSRF mint failure status as the protected request status", async () => {
    const previousDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: { cookie: "", location: { origin: "https://app.test" }, baseURI: "https://app.test/", querySelector: () => null },
    });
    let calls = 0;
    const fetch = (async () => {
      calls++;
      return new Response(JSON.stringify({ error: "private mint detail" }), { status: 503 });
    }) as unknown as typeof globalThis.fetch;
    try {
      const result = await requestForm("/items", { data: {}, csrf: true, diagnostics: true, fetch });
      expect(calls).toBe(1);
      expect(result.status).toBe(0);
      expect(result.diagnostic).toEqual({ kind: "http" });
    } finally {
      if (previousDocument) Object.defineProperty(globalThis, "document", previousDocument);
      else Reflect.deleteProperty(globalThis, "document");
    }
  });

  it("classifies CSRF mint transport failures as network failures", async () => {
    const previousDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: { cookie: "", location: { origin: "https://app.test" }, baseURI: "https://app.test/", querySelector: () => null },
    });
    const fetch = (async () => { throw new TypeError("private mint transport detail"); }) as unknown as typeof globalThis.fetch;
    try {
      const result = await requestForm("/items", { data: {}, csrf: true, diagnostics: true, fetch });
      expect(result.status).toBe(0);
      expect(result.diagnostic).toEqual({ kind: "network" });
    } finally {
      if (previousDocument) Object.defineProperty(globalThis, "document", previousDocument);
      else Reflect.deleteProperty(globalThis, "document");
    }
  });

  it("classifies malformed CSRF mint JSON as a parse failure", async () => {
    const previousDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: { cookie: "", location: { origin: "https://app.test" }, baseURI: "https://app.test/", querySelector: () => null },
    });
    const fetch = (async () => new Response("not json", { status: 200 })) as unknown as typeof globalThis.fetch;
    try {
      const result = await requestForm("/items", { data: {}, csrf: true, diagnostics: true, fetch });
      expect(result.status).toBe(0);
      expect(result.diagnostic).toEqual({ kind: "parse" });
    } finally {
      if (previousDocument) Object.defineProperty(globalThis, "document", previousDocument);
      else Reflect.deleteProperty(globalThis, "document");
    }
  });

  it("reports network failures with status 0", async () => {
    const fetch = (async () => { throw new TypeError("connection refused"); }) as unknown as typeof globalThis.fetch;

    const result = await requestForm("/items", { data: {}, fetch });

    expect(result).toEqual({ ok: false, status: 0, error: "connection refused" });
  });

  it("passes a FormData body through unchanged", async () => {
    const form = new FormData();
    form.set("title", "New");
    let seen: BodyInit | null | undefined;
    let contentType: string | null = "unset";
    const fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      seen = init?.body;
      contentType = new Headers(init?.headers).get("content-type");
      return json({ ok: true });
    }) as unknown as typeof globalThis.fetch;

    const result = await requestForm("/items", { body: form, fetch });

    expect(result.ok).toBe(true);
    expect(seen).toBe(form);
    expect(contentType).toBeNull();
  });

  it("does not throw when the payload fails validation", async () => {
    const fetch = (async () => json({ id: "nope" })) as unknown as typeof globalThis.fetch;

    const result = await requestForm<{ id: number }>("/items", {
      data: {},
      fetch,
      validate: (value): value is { id: number } =>
        typeof value === "object" && value !== null && typeof (value as { id?: unknown }).id === "number",
    });

    expect(result).toEqual({ ok: false, status: 200, error: "Response JSON failed validation." });
  });

  it("does not throw when the payload cannot be serialized", async () => {
    const data: Record<string, unknown> = {};
    data.self = data;
    const result = await requestForm("/items", { data, diagnostics: true });

    expect(result.ok).toBe(false);
    expect(result.status).toBe(0);
    expect(typeof result.error).toBe("string");
    expect(result.diagnostic).toEqual({ kind: "other" });
  });

  it("treats a 204 response as a success without data", async () => {
    const fetch = (async () => new Response(null, { status: 204 })) as unknown as typeof globalThis.fetch;

    const result = await requestForm("/items/1", { method: "DELETE", fetch });

    expect(result).toEqual({ ok: true, status: 204, data: undefined });
  });

  it("forwards CSRF options", async () => {
    const previousDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: {
        cookie: "csrf_token=form-token",
        location: { origin: "https://app.test" },
        baseURI: "https://app.test/",
      },
    });
    const seen: { header: string | null } = { header: null };
    const fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      seen.header = new Headers(init?.headers).get("x-csrf-token");
      return json({ ok: true });
    }) as unknown as typeof globalThis.fetch;
    try {
      await requestForm("/items", { data: {}, csrf: true, fetch });
      expect(seen.header).toBe("form-token");
    } finally {
      if (previousDocument) Object.defineProperty(globalThis, "document", previousDocument);
      else Reflect.deleteProperty(globalThis, "document");
    }
  });
});
