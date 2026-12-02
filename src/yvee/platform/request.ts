import { readCookie } from "./cookie";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function bodyMessage(body: unknown): string | undefined {
  if (!isRecord(body)) return undefined;
  if (typeof body.error === "string" && body.error) return body.error;
  if (typeof body.message === "string" && body.message) return body.message;
  return undefined;
}

/**
 * Non-success HTTP response. `body` holds the parsed JSON error body when one
 * was readable. The message is the explicit `message` argument, then a string
 * `error` or `message` field on `body`, then `HTTP <status> <statusText>`.
 */
export class HTTPError extends Error {
  /** Parsed JSON body of the response, or `undefined` when it was not JSON. */
  readonly body?: unknown;

  constructor(readonly response: Response, message?: string, body?: unknown) {
    super(message ?? bodyMessage(body) ?? `HTTP ${response.status} ${response.statusText}`);
    this.name = "HTTPError";
    if (body !== undefined) this.body = body;
  }

  /**
   * Builds an `HTTPError` after cloning the response and parsing its JSON body.
   * The clone is taken first, so `response` stays readable for other callers.
   * Parse failures leave `body` undefined.
   */
  static async fromResponse(response: Response, message?: string): Promise<HTTPError> {
    let body: unknown;
    try {
      body = await response.clone().json();
    } catch {
      body = undefined;
    }
    return new HTTPError(response, message, body);
  }
}

export interface RequestRetry {
  /** Additional attempts, from 0 to 5. Only GET, HEAD and OPTIONS may retry. */
  attempts: number;
  delayMs?: number;
  /** @experimental Use bounded exponential backoff with full jitter by default. */
  backoff?: "exponential";
  /** @experimental Maximum exponential delay in milliseconds; defaults to 30,000. */
  maxDelayMs?: number;
  /** @experimental Disable full jitter for deterministic exponential delays. */
  jitter?: boolean;
}

export interface CsrfOptions {
  /** Header carrying the token. Defaults to `x-csrf-token`. */
  header?: string;
  /** JSON body field carrying the token. Defaults to `csrfToken`. */
  field?: string;
  /** Token minting endpoint. Defaults to `/csrf`; `false` disables minting. */
  endpoint?: string | false;
  /** Additional origins allowed for CSRF protected requests and token minting. */
  allowedOrigins?: readonly string[];
}

interface CsrfPlan {
  header: string;
  field: string;
  endpoint: string | false;
  allowedOrigins: readonly string[];
}

interface CsrfOrigins {
  requestOrigin: string;
  requestUrl: string;
  allowed: Set<string>;
  mintEndpoint: string | false;
  mintCacheKey: string | false;
}

export interface JSONRequestOptions<T> extends RequestInit {
  validate: (value: unknown) => value is T;
  retry?: RequestRetry;
  fetch?: typeof globalThis.fetch;
  /** @experimental Receives redacted request failure details; callback errors are ignored. */
  onDiagnostic?: (diagnostic: { kind: "network" | "http" | "parse" | "validation" | "timeout" | "cancelled" | "other"; status?: number }) => void;
  /**
   * Attaches a CSRF token to the request header and, for a JSON body, a body
   * field. `true` uses the `x-csrf-token` header, the `csrfToken` field, the
   * `csrf_token` cookie, a `meta[name="csrf-token"]` tag, then a cached or
   * freshly minted token from `GET /csrf`. Existing body fields are never
   * overwritten.
   */
  csrf?: boolean | CsrfOptions;
}

/** Browser minting is cached per transport, endpoint and request origin. */
const mintedTokens = new WeakMap<typeof globalThis.fetch, Map<string, Promise<string>>>();

function csrfPlan(csrf: boolean | CsrfOptions | undefined): CsrfPlan | undefined {
  if (!csrf) return undefined;
  const options = csrf === true ? {} : csrf;
  return {
    header: options.header ?? "x-csrf-token",
    field: options.field ?? "csrfToken",
    endpoint: options.endpoint ?? "/csrf",
    allowedOrigins: options.allowedOrigins ?? [],
  };
}

function httpOrigin(url: URL): string {
  if ((url.protocol !== "http:" && url.protocol !== "https:") || url.origin === "null") {
    throw new TypeError("CSRF requests require an HTTP(S) origin.");
  }
  return url.origin;
}

function allowedCsrfOrigins(values: readonly string[]): Set<string> {
  const origins = new Set<string>();
  for (const value of values) {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      throw new TypeError("CSRF allowedOrigins entries must be absolute origins.");
    }
    if (!/^https?:\/\/[^\/\\?#@\s]+\/?$/i.test(value)) {
      throw new TypeError("CSRF allowedOrigins entries may contain only an origin.");
    }
    origins.add(httpOrigin(url));
  }
  return origins;
}

function csrfOrigins(input: RequestInfo | URL, plan: CsrfPlan): CsrfOrigins {
  const browser = typeof document !== "undefined";
  const allowed = allowedCsrfOrigins(plan.allowedOrigins);
  let pageOrigin: string | undefined;
  if (browser) {
    try {
      const location = (document as Document).location;
      if (location?.origin) pageOrigin = httpOrigin(new URL(location.origin));
    } catch {
      pageOrigin = undefined;
    }
    if (!pageOrigin && allowed.size === 0) throw new TypeError("CSRF requires a reliable browser origin or an explicit origin allowlist.");
  }

  if (pageOrigin) allowed.add(pageOrigin);
  const base = pageOrigin ? (document.baseURI || `${pageOrigin}/`) : undefined;
  let requestUrl: URL;
  try {
    const raw = input instanceof Request ? input.url : String(input);
    requestUrl = base ? new URL(raw, base) : new URL(raw);
  } catch {
    throw new TypeError("CSRF request targets must be valid absolute URLs outside the browser.");
  }
  const requestOrigin = httpOrigin(requestUrl);
  if (!allowed.has(requestOrigin)) {
    throw new TypeError("CSRF request origin is not allowed.");
  }

  if (plan.endpoint === false) return { requestOrigin, requestUrl: requestUrl.href, allowed, mintEndpoint: false, mintCacheKey: false };
  let mintUrl: URL;
  try {
    mintUrl = base ? new URL(plan.endpoint, base) : new URL(plan.endpoint);
  } catch {
    throw new TypeError("CSRF token endpoints must be valid absolute URLs outside the browser.");
  }
  const mintOrigin = httpOrigin(mintUrl);
  if (!allowed.has(mintOrigin)) {
    throw new TypeError("CSRF token endpoint origin is not allowed.");
  }
  return {
    requestOrigin,
    requestUrl: requestUrl.href,
    allowed,
    mintEndpoint: mintUrl.href,
    mintCacheKey: `${mintUrl.href}\n${requestOrigin}`,
  };
}

function metaCsrfToken(): string | undefined {
  if (typeof document === "undefined" || typeof document.querySelector !== "function") return undefined;
  const content = document.querySelector('meta[name="csrf-token"]')?.getAttribute("content");
  return content || undefined;
}

function checkCsrfResponse(response: Response, allowed: Set<string>): void {
  if (response.type === "opaqueredirect" || response.redirected || (response.status >= 300 && response.status < 400)) {
    throw new TypeError("CSRF requests do not allow redirects.");
  }
  if (response.url) {
    let origin: string;
    try {
      origin = httpOrigin(new URL(response.url));
    } catch {
      throw new TypeError("CSRF response URL must have a valid HTTP(S) origin.");
    }
    if (!allowed.has(origin)) throw new TypeError("CSRF response origin is not allowed.");
  }
}

async function mintCsrfToken(endpoint: string, cacheKey: string, allowed: Set<string>, transport: typeof globalThis.fetch, signal?: AbortSignal | null, onNetworkFailure?: () => void, onHttpFailure?: () => void, onParseFailure?: () => void): Promise<string> {
  // A server module may handle many unrelated requests. Never retain a token
  // there: endpoint-only state would let one request reuse another's token.
  const cache = typeof document === "undefined"
    ? undefined
    : mintedTokens.get(transport) ?? new Map<string, Promise<string>>();
  if (cache) {
    const cached = cache.get(cacheKey);
    if (cached) return cached;
    mintedTokens.set(transport, cache);
  }
  const init: RequestInit = { method: "GET", headers: { accept: "application/json" }, redirect: "manual" };
  if (signal) init.signal = signal;
  const pending = (async () => {
    let response: Response;
    try {
      response = await transport(endpoint, init);
    } catch (error) {
      if (signal?.aborted) throw signal.reason;
      onNetworkFailure?.();
      throw error;
    }
    checkCsrfResponse(response, allowed);
    if (!response.ok) {
      onHttpFailure?.();
      throw await HTTPError.fromResponse(response);
    }
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      if (signal?.aborted) throw signal.reason;
      onParseFailure?.();
      throw new TypeError(`CSRF token endpoint ${endpoint} did not return JSON.`);
    }
    const token = isRecord(body)
      ? typeof body.csrfToken === "string"
        ? body.csrfToken
        : typeof body.token === "string"
          ? body.token
          : undefined
      : undefined;
    if (!token) throw new TypeError(`CSRF token endpoint ${endpoint} returned no token.`);
    return token;
  })().catch((error) => {
    cache?.delete(cacheKey);
    throw error;
  });
  cache?.set(cacheKey, pending);
  return pending;
}

async function resolveCsrfToken(plan: CsrfPlan, origins: CsrfOrigins, transport: typeof globalThis.fetch, signal?: AbortSignal | null, onNetworkFailure?: () => void, onHttpFailure?: () => void, onParseFailure?: () => void): Promise<string> {
  const readable = readCookie("csrf_token") ?? metaCsrfToken();
  if (readable) return readable;
  if (origins.mintEndpoint === false || origins.mintCacheKey === false) {
    throw new TypeError("No CSRF token is available; enable minting or provide a csrf_token cookie or meta tag.");
  }
  return mintCsrfToken(origins.mintEndpoint, origins.mintCacheKey, origins.allowed, transport, signal, onNetworkFailure, onHttpFailure, onParseFailure);
}

async function withCsrf(init: RequestInit, plan: CsrfPlan, origins: CsrfOrigins, transport: typeof globalThis.fetch, signal?: AbortSignal | null, onNetworkFailure?: () => void, onHttpFailure?: () => void, onParseFailure?: () => void): Promise<RequestInit> {
  const token = await resolveCsrfToken(plan, origins, transport, signal, onNetworkFailure, onHttpFailure, onParseFailure);
  const headers = new Headers(init.headers);
  headers.set(plan.header, token);
  let body = init.body;
  const contentType = headers.get("content-type");
  if (typeof body === "string" && (contentType === null || contentType.includes("json"))) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(body);
    } catch {
      parsed = undefined;
    }
    if (isRecord(parsed) && !Object.hasOwn(parsed, plan.field)) {
      Object.defineProperty(parsed, plan.field, {
        configurable: true,
        enumerable: true,
        value: token,
        writable: true,
      });
      body = JSON.stringify(parsed);
      if (contentType === null) headers.set("content-type", "application/json");
    }
  }
  return { ...init, headers, ...(body === undefined ? {} : { body }) };
}

function delay(ms: number, signal?: AbortSignal | null) {
  signal?.throwIfAborted();
  return new Promise<void>((resolve, reject) => {
    const abort = () => { clearTimeout(timer); reject(signal?.reason); };
    const timer = setTimeout(() => { signal?.removeEventListener("abort", abort); resolve(); }, ms);
    signal?.addEventListener("abort", abort, { once: true });
  });
}

/** HTTP/status failures are distinct from JSON parsing and caller validation failures. */
async function requestJSONImpl<T>(input: RequestInfo | URL, options: JSONRequestOptions<T>, onResponse?: (response: Response) => void): Promise<T> {
  const { validate, retry, fetch: transport = globalThis.fetch, csrf, onDiagnostic, ...rest } = options;
  let init: RequestInit = rest;
  const signal = init.signal === undefined ? (input instanceof Request ? input.signal : undefined) : init.signal;
  let failureKind: "network" | "http" | "parse" | "validation" | "timeout" | "cancelled" | "other" = "other";
  let failureStatus: number | undefined;
  const reportDiagnostic = (kind: typeof failureKind, status?: number) => {
    const diagnostic: { kind: typeof kind; status?: number } = { kind };
    if (status !== undefined) diagnostic.status = status;
    try { onDiagnostic?.(diagnostic); } catch { /* Diagnostics cannot change request behavior. */ }
  };
  const invalidRetry = (message: string): never => {
    const error = new TypeError(message);
    reportDiagnostic("other");
    throw error;
  };
  const method = (init.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
  const attempts = retry?.attempts ?? 0;
  const delayMs = retry?.delayMs ?? 100;
  const backoff = retry?.backoff;
  const maxDelayMs = retry?.maxDelayMs === undefined ? 30_000 : retry.maxDelayMs;
  const jitter = retry?.jitter === undefined ? true : retry.jitter;
  if (!Number.isInteger(attempts) || attempts < 0 || attempts > 5 || !Number.isFinite(delayMs) || delayMs < 0) {
    invalidRetry("Retries require 0–5 additional attempts and a finite nonnegative delay.");
  }
  if (backoff !== undefined && backoff !== "exponential") {
    invalidRetry('Retry backoff must be "exponential" when specified.');
  }
  if (backoff === "exponential") {
    if (!Number.isFinite(maxDelayMs) || maxDelayMs < 0) {
      invalidRetry("Exponential retry maxDelayMs must be finite and nonnegative.");
    }
    if (typeof jitter !== "boolean") {
      invalidRetry("Exponential retry jitter must be a boolean.");
    }
  } else if (retry?.maxDelayMs !== undefined || retry?.jitter !== undefined) {
    invalidRetry('Retry maxDelayMs and jitter require backoff: "exponential".');
  }
  const retryDelay = (retryNumber: number): number => {
    if (backoff !== "exponential") return delayMs;
    // Clamp before multiplication can overflow; maxDelayMs is already finite.
    let bounded = Math.min(delayMs, maxDelayMs);
    for (let i = 0; i < retryNumber && bounded < maxDelayMs; i++) {
      bounded = Math.min(maxDelayMs, bounded * 2);
    }
    if (delayMs === 0 || maxDelayMs === 0) bounded = 0;
    return jitter ? Math.random() * bounded : bounded;
  };
  if (attempts && (!["GET", "HEAD", "OPTIONS"].includes(method) || init.body != null || (input instanceof Request && input.body !== null))) {
    invalidRetry("Only bodyless GET, HEAD and OPTIONS requests may retry.");
  }
  try {
    const plan = csrfPlan(csrf);
    let origins: CsrfOrigins | undefined;
    let target = input;
    if (plan) {
      origins = csrfOrigins(input, plan);
      target = input instanceof Request ? input : origins.requestUrl;
      init = { ...await withCsrf(init, plan, origins, transport, signal, () => { failureKind = "network"; }, () => { failureKind = "http"; }, () => { failureKind = "parse"; }), redirect: "manual" };
    }
    for (let attempt = 0; ; attempt++) {
      signal?.throwIfAborted();
      let response: Response;
      try {
        response = await transport(target, init);
        onResponse?.(response);
      } catch (error) {
        if (signal?.aborted) throw signal.reason;
        failureKind = "network";
        if (attempt >= attempts || !(error instanceof TypeError)) throw error;
        await delay(retryDelay(attempt), signal);
        continue;
      }
      signal?.throwIfAborted();
      if (origins) checkCsrfResponse(response, origins.allowed);
      if (!response.ok) {
        failureKind = "http";
        failureStatus = response.status;
        const error = await HTTPError.fromResponse(response);
        if (attempt >= attempts || ![408, 429, 500, 502, 503, 504].includes(response.status)) throw error;
        await response.body?.cancel();
        await delay(retryDelay(attempt), signal);
        continue;
      }
      let value: unknown;
      try {
        value = await response.json();
      } catch (error) {
        if (signal?.aborted) throw signal.reason;
        failureKind = "parse";
        throw error;
      }
      signal?.throwIfAborted();
      if (!validate(value)) {
        failureKind = "validation";
        throw new TypeError("Response JSON failed validation.");
      }
      return value;
    }
  } catch (error) {
    const reason = signal?.aborted ? signal.reason : error;
    let timeout = false;
    if (signal?.aborted) {
      try {
        timeout = reason !== null && (typeof reason === "object" || typeof reason === "function")
          && (reason as { name?: unknown }).name === "TimeoutError";
      } catch { /* A hostile reason getter cannot affect the original failure. */ }
    }
    const kind = signal?.aborted
      ? (timeout ? "timeout" : "cancelled")
      : failureKind;
    // Only a protected request's non-success response has an associated status.
    reportDiagnostic(kind, kind === "http" ? failureStatus : undefined);
    throw error;
  }
}

/** Fetches JSON and optionally reports a redacted diagnostic at failure. */
export function requestJSON<T>(input: RequestInfo | URL, options: JSONRequestOptions<T>): Promise<T> {
  return requestJSONImpl(input, options);
}

export interface FormRequestOptions<T> extends Omit<RequestInit, "body"> {
  /** JSON payload, serialized as the request body. Ignored when `body` is set. */
  data?: unknown;
  /** Raw body such as `FormData`; takes precedence over `data`. */
  body?: BodyInit | null;
  /** Optional validator for the parsed JSON success payload. */
  validate?: (value: unknown) => value is T;
  /** CSRF options forwarded to `requestJSON`. */
  csrf?: boolean | CsrfOptions;
  fetch?: typeof globalThis.fetch;
  /** @experimental Adds a redacted failure diagnostic to the result. */
  diagnostics?: true;
}

export interface FormResult<T> {
  ok: boolean;
  /** HTTP status, or `0` when no response was received. */
  status: number;
  data?: T | undefined;
  /** Server error text when available, otherwise the failure message. */
  error?: string | undefined;
  /** @experimental Present only when `FormRequestOptions.diagnostics` is true and the request fails. */
  diagnostic?: { kind: "network" | "http" | "parse" | "validation" | "timeout" | "cancelled" | "other"; status?: number };
}

/**
 * Submits a JSON or `FormData` body without throwing.
 * HTTP and network failures resolve to `{ ok: false, status, error }`; a
 * missing response reports status `0`. A 204/205 success has no `data`.
 */
export async function requestForm<T = unknown>(url: string | URL, options: FormRequestOptions<T> = {}): Promise<FormResult<T>> {
  const { data, body, validate, csrf, diagnostics, fetch: transport, method = "POST", headers: givenHeaders, ...init } = options;
  let response: Response | undefined;
  let diagnostic: NonNullable<FormResult<T>["diagnostic"]> | undefined;
  try {
    const headers = new Headers(givenHeaders);
    let payload: BodyInit | null = body ?? null;
    if (payload === null && data !== undefined) {
      payload = JSON.stringify(data);
      if (!headers.has("content-type")) headers.set("content-type", "application/json");
    }
    const request: JSONRequestOptions<T> = {
      ...init,
      method,
      headers,
      body: payload,
      validate: validate ?? ((candidate: unknown): candidate is T => true),
    };
    if (transport !== undefined) request.fetch = transport;
    if (csrf !== undefined) request.csrf = csrf;
    if (diagnostics) request.onDiagnostic = (value) => { diagnostic = value; };
    const value = await requestJSONImpl<T>(url, request, (received) => { response = received; });
    return { ok: true, status: response?.status ?? 0, data: value };
  } catch (error) {
    if (error instanceof HTTPError) {
      const result: FormResult<T> = { ok: false, status: response?.status ?? 0, error: error.message };
      if (diagnostics) result.diagnostic = diagnostic ?? { kind: "other" };
      return result;
    }
    const status = response?.status ?? 0;
    if (response?.ok && (status === 204 || status === 205)) {
      return { ok: true, status, data: undefined };
    }
    const result: FormResult<T> = { ok: false, status, error: error instanceof Error ? error.message : String(error) };
    if (diagnostics) result.diagnostic = diagnostic ?? { kind: "other" };
    return result;
  }
}
