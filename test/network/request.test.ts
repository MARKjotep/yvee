import { expect, it } from "bun:test";
import { requestJSON, HTTPError } from "../../src";

const validate = (value: unknown): value is { count: number } =>
  typeof value === "object" && value !== null && "count" in value && typeof value.count === "number";
const transport = (handler: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>) => handler as typeof fetch;

it("forwards request options and validates parsed JSON", async () => {
  const abort = new AbortController();
  const result = await requestJSON("https://example.test", {
    validate, signal: abort.signal, headers: { accept: "application/json" },
    fetch: transport(async (_input, init) => {
      expect(init?.signal).toBe(abort.signal);
      expect(init?.headers).toEqual({ accept: "application/json" });
      return Response.json({ count: 2 });
    }),
  });
  expect(result.count).toBe(2);
});

it("distinguishes HTTP, parsing and validation errors without retrying bad data", async () => {
  let calls = 0;
  for (const [response, error] of [[new Response("missing", { status: 404 }), HTTPError], [new Response("{bad"), SyntaxError], [Response.json({ count: "wrong" }), TypeError]] as const) {
    const promise = requestJSON("/api", { validate, retry: { attempts: 2, delayMs: 0 }, fetch: transport(async () => { calls++; return response; }) });
    await expect(promise).rejects.toBeInstanceOf(error);
  }
  expect(calls).toBe(3);
});

it("reports only safe diagnostics at request failure boundaries", async () => {
  const cases: Array<{
    fetch: typeof fetch;
    validate?: (value: unknown) => value is { count: number };
    kind: string;
    status?: number;
  }> = [
    { fetch: transport(async () => { throw new TypeError("private transport detail"); }), kind: "network" },
    { fetch: transport(async () => new Response("private server body", { status: 418 })), kind: "http", status: 418 },
    { fetch: transport(async () => new Response("not json")), kind: "parse" },
    { fetch: transport(async () => Response.json({ count: "wrong" })), kind: "validation" },
    { fetch: transport(async () => Response.json({ count: 1 })), validate: () => { throw new Error("private validator detail"); }, kind: "other" },
  ];
  for (const entry of cases) {
    let diagnostic: unknown;
    await expect(requestJSON("https://private.example/secret?token=abc", {
      validate: entry.validate ?? validate,
      fetch: entry.fetch,
      onDiagnostic: (value) => { diagnostic = value; },
    })).rejects.toBeDefined();
    expect(diagnostic).toEqual(entry.status === undefined ? { kind: entry.kind } : { kind: entry.kind, status: entry.status });
    expect(JSON.stringify(diagnostic)).not.toContain("private");
    expect(JSON.stringify(diagnostic)).not.toContain("token");
  }
});

it("isolates diagnostic callback failures and distinguishes timeout from cancellation", async () => {
  await expect(requestJSON("/api", {
    validate,
    fetch: transport(async () => { throw new TypeError("original network failure"); }),
    onDiagnostic: () => { throw new Error("diagnostic callback failure"); },
  })).rejects.toThrow("original network failure");

  for (const [reason, kind] of [[Object.assign(new Error("deadline"), { name: "TimeoutError" }), "timeout"], [new Error("caller stopped"), "cancelled"]] as const) {
    const controller = new AbortController();
    let diagnostic: unknown;
    const pending = requestJSON("/api", {
      validate,
      signal: controller.signal,
      fetch: transport(async (_input, init) => new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(init.signal?.reason), { once: true });
      })),
      onDiagnostic: (value) => { diagnostic = value; },
    });
    controller.abort(reason);
    await expect(pending).rejects.toBe(reason);
    expect(diagnostic).toEqual({ kind });
  }
});

it("bounds safe-method retries and rejects retrying a POST before sending it", async () => {
  let calls = 0;
  const fetch = transport(async () => ++calls < 3 ? new Response(null, { status: 503 }) : Response.json({ count: 3 }));
  expect(await requestJSON("/api", { validate, fetch, retry: { attempts: 2, delayMs: 0 } })).toEqual({ count: 3 });
  expect(calls).toBe(3);
  await expect(requestJSON("/api", { validate, fetch, method: "POST", retry: { attempts: 1 } })).rejects.toThrow("bodyless");
  expect(calls).toBe(3);
  await expect(requestJSON("/api", { validate, fetch: transport(async () => { throw new TypeError("offline"); }), retry: { attempts: 1, delayMs: 0 } })).rejects.toThrow("offline");
});

it("honors inherited request signals and aborts retry backoff", async () => {
  const controller = new AbortController();
  let calls = 0;
  const request = new Request("https://example.test", { signal: controller.signal });
  const pending = requestJSON(request, {
    validate, retry: { attempts: 2, delayMs: 1000, backoff: "exponential", jitter: false },
    fetch: transport(async () => { calls++; setTimeout(() => controller.abort(), 0); return new Response(null, { status: 503 }); }),
  });
  await expect(pending).rejects.toBeInstanceOf(DOMException);
  expect(calls).toBe(1);
});

it("uses capped exponential full jitter when explicitly enabled", async () => {
  const waits: number[] = [];
  const originalTimeout = globalThis.setTimeout;
  const originalRandom = Math.random;
  globalThis.setTimeout = ((handler: TimerHandler, timeout?: number) => {
    waits.push(timeout ?? 0);
    queueMicrotask(() => typeof handler === "function" && handler());
    return 1 as ReturnType<typeof setTimeout>;
  }) as typeof setTimeout;
  Math.random = () => 0.5;
  try {
    let calls = 0;
    await requestJSON("/api", {
      validate,
      retry: { attempts: 3, delayMs: 100, backoff: "exponential", maxDelayMs: 250 },
      fetch: transport(async () => ++calls < 4 ? new Response(null, { status: 503 }) : Response.json({ count: 4 })),
    });
    expect(waits).toEqual([50, 100, 125]);
  } finally {
    globalThis.setTimeout = originalTimeout;
    Math.random = originalRandom;
  }
});

it("keeps fixed-delay retries by default and permits deterministic exponential timing", async () => {
  const waits: number[] = [];
  const originalTimeout = globalThis.setTimeout;
  const originalRandom = Math.random;
  globalThis.setTimeout = ((handler: TimerHandler, timeout?: number) => {
    waits.push(timeout ?? 0);
    queueMicrotask(() => typeof handler === "function" && handler());
    return 1 as ReturnType<typeof setTimeout>;
  }) as typeof setTimeout;
  Math.random = () => 0.9;
  try {
    let calls = 0;
    const fetch = transport(async () => ++calls < 3 ? new Response(null, { status: 503 }) : Response.json({ count: 3 }));
    await requestJSON("/api", { validate, retry: { attempts: 2, delayMs: 17 }, fetch });
    expect(waits).toEqual([17, 17]);
    waits.length = 0;
    calls = 0;
    await requestJSON("/api", {
      validate, retry: { attempts: 2, delayMs: 17, backoff: "exponential", jitter: false }, fetch,
    });
    expect(waits).toEqual([17, 34]);
    waits.length = 0;
    calls = 0;
    await requestJSON("/api", {
      validate,
      retry: { attempts: 1, delayMs: 17, backoff: "exponential", maxDelayMs: 0, jitter: false },
      fetch: transport(async () => ++calls % 2 === 0 ? Response.json({ count: 3 }) : new Response(null, { status: 503 })),
    });
    expect(waits).toEqual([0]);
  } finally {
    globalThis.setTimeout = originalTimeout;
    Math.random = originalRandom;
  }
});

it("validates exponential retry bounds before sending", async () => {
  let calls = 0;
  const fetch = transport(async () => { calls++; return Response.json({ count: 1 }); });
  for (const retry of [
    { attempts: 1, backoff: "exponential", maxDelayMs: -1 },
    { attempts: 1, backoff: "exponential", maxDelayMs: Number.POSITIVE_INFINITY },
    { attempts: 1, backoff: "exponential", maxDelayMs: Number.NaN },
    { attempts: 1, backoff: "exponential", jitter: "sometimes" },
    { attempts: 1, jitter: false },
  ] as unknown as NonNullable<Parameters<typeof requestJSON>[1]>["retry"][]) {
    let diagnostic: unknown;
    await expect(requestJSON("/api", { validate, fetch, retry, onDiagnostic: value => { diagnostic = value; } })).rejects.toBeInstanceOf(TypeError);
    expect(diagnostic).toEqual({ kind: "other" });
  }
  expect(calls).toBe(0);
});

it("preserves an AbortSignal timeout reason when the transport honors it", async () => {
  let calls = 0;
  const timedOut = AbortSignal.timeout(50);
  await expect(requestJSON("/api", {
    validate,
    signal: timedOut,
    fetch: transport(async (_input, init) => {
      calls++;
      return new Promise<Response>((resolve, reject) => {
        const signal = init?.signal;
        const abort = () => { clearTimeout(timer); reject(signal?.reason); };
        const timer = setTimeout(() => {
          signal?.removeEventListener("abort", abort);
          resolve(Response.json({ count: 1 }));
        }, 100);
        signal?.addEventListener("abort", abort, { once: true });
      });
    }),
  })).rejects.toMatchObject({ name: "TimeoutError" });
  expect(calls).toBe(1);
});

it("cancels response JSON parsing when the forwarded signal aborts", async () => {
  const abort = new AbortController();
  let bodyStarted!: () => void;
  const firstChunk = new Promise<void>((resolve) => { bodyStarted = resolve; });
  const pending = requestJSON("https://example.test", {
    validate,
    signal: abort.signal,
    fetch: transport(async (_input, init) => {
      expect(init?.signal).toBe(abort.signal);
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          const cancel = () => controller.error(abort.signal.reason);
          abort.signal.addEventListener("abort", cancel, { once: true });
          controller.enqueue(new TextEncoder().encode('{"count":'));
          bodyStarted();
        },
      });
      return new Response(body);
    }),
  });

  await firstChunk;
  abort.abort();
  await expect(pending).rejects.toBe(abort.signal.reason);
});
