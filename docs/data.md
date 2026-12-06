# Data

Yvee includes small, explicit helpers for browser persistence and network
traffic. They are exported from `yvee` and work without a framework adapter.

Related guides: [State](state.md) for reactive values, [Scopes](scopes.md) for
shared services, and [Rendering](rendering.md) for request-owned data.

## Browser storage

`local` and `session` are `BrowserStore` instances backed by `localStorage` and
`sessionStorage`. Values are stored as JSON. They access the browser storage
area when an operation runs; they do not probe it at import time. Without
`window`, reads return their fallback (or `undefined` when none was supplied),
while writes and removals are no-ops. This does not provide server-side
persistence.

Browser storage is not automatically merged into server-rendered state during
hydration. Derive initial markup from request/URL data or an explicit server
bootstrap value, then let application code decide when browser-only preferences
should affect the UI. For an initial region, a URL selector wins; without one,
the route's default region is rendered even if the current tab has an older
remembered region in `sessionStorage`.

Both storage areas are readable and changeable by JavaScript running on the
same origin. Validation can reject malformed values, but it does not make stored
data confidential or protect it from modification. Do not store secrets,
long-lived session credentials or sensitive personal data there by default. A
server-managed secure cookie may be an option for session credentials; cookie
authentication and its settings belong to your application and server, not
Yvee. Your application must also partition data by account or tenant and clear
the appropriate entries when users switch accounts or log out. Yvee does not
provide account isolation or automatic storage cleanup. The small
[account-scoped storage example](../examples/account-storage/index.ts) namespaces a
known key set and clears that set on account change; a namespace is organization,
not an access-control or confidentiality boundary.

```ts
import { local, session } from "yvee";

local.set("theme", "dark");
const theme = local.get("theme", "light").value;

local.get("theme", "light").set("dark").save();

session.set("draft", { title: "Untitled" });
const hasDraft = session.has("draft");
session.remove("draft");
```

`BrowserStore` methods:

- `get(key, fallback?)` returns a `StoredValue`; `.value` is the current value.
- `get(key, validate)` returns a validated `StoredValue`; `.value` is the value or `undefined`.
- `set(key, value)` writes immediately and returns the `StoredValue`.
- `remove(key)` deletes the entry.
- `has(key)` reports whether the key exists.
- `versioned(key, schema)` creates a validated versioned accessor.
- `watch(key, callback, options?)` listens for native `storage` events.

`StoredValue<T>` is a staged value. Assigning `.value` or calling `.set()`
changes memory; `.save()` persists and `.remove()` deletes its key. `.as`
provides `str()`, `int()`, `float()`, `bool()` and `json()` conversions.

Fallbacks and failures depend on the operation:

- `get(key, fallback)` returns the fallback for an absent key, denied or failed
  reads, or malformed JSON. A stored `null` is a value, so it does not select
  the fallback. The fallback is not written.
- `get(key, validate)` returns a `StoredValue` whose `.value` is `undefined`
  for an absent or unreadable key, malformed JSON, a rejected value, or a
  validator that throws. It leaves the entry in storage; call `.remove()` on
  the returned value to discard it. The fallback overload trusts its generic
  type for parsed data; it does not validate it.
- Changing a returned value with `.value = ...` or `.set(...)` only stages it in
  memory. `.save()` writes the staged JSON value. `local.set()` and
  `session.set()` write immediately.
- `save()`, `local.set()`, `session.set()`, and `remove()` propagate storage
  access and operation errors when `window` is available. JSON serialization
  errors during a save also propagate. A failed save does not mean the value
  was persisted. With no `window`, staged saves, immediate writes, and removes
  are no-ops.
- `has()` returns `false` without `window`; in a browser it can throw if storage
  access or `getItem()` fails. `watch()` is a no-op without `window` or when its
  signal/scope is already inactive; in a browser, storage access or its initial
  read can throw before the listener is attached.

In a browser, storage can be unavailable or restricted, and writes can fail
because access is denied, quota is exhausted, or a value cannot be serialized.
These failures do not trigger an automatic alternate backend or cleanup.
Catch propagated failures when the application needs to tell the user whether
data was saved or offer another action; a successful in-memory update does not
establish persistence. For example, keep an optional preference write separate
from a successful login, and report the actual error to application code:

    import { local } from "yvee";

    async function loginAndRememberTheme(
      login: () => Promise<void>,
      reportPersistenceFailure: (error: unknown) => void,
    ) {
      await login(); // A failed login still rejects.
      try {
        local.set("theme", "dark");
      } catch (error) {
        reportPersistenceFailure(error); // Show that the preference was not saved.
      }
    }

The same boundary applies to `session`, staged `.save()`, and either form of
`.remove()`. Handle serialization errors too, or rethrow errors your app cannot
recover from. When persistence is required, let failures propagate rather than
treating the operation as saved. Without `window`, writes are no-ops and cannot
confirm persistence. Private browsing, third-party iframe, and WebView
policies vary by browser and configuration. The focused storage tests use
deterministic simulated `Storage` objects to exercise quota/access errors,
malformed JSON and validation behavior; they do not reproduce actual browser
quota, private-mode, iframe or WebView behavior. See [storage fallback tests](../test/storage/browser-storage.test.ts),
[validation tests](../test/yvee/storage-validate.test.ts), and
[versioned storage tests](../test/storage/migrations.test.ts).

Yvee uses the browser's origin storage and does not create a separate storage
partition for embedded content. When browser policy permits access, a
third-party iframe can share that origin's storage with first-party documents;
some browsers or privacy configurations may instead block or partition it.
Do not rely on embedding context to isolate account or tenant data. The
cross-site Playwright fixture observed shared storage in its tested browser
versions; this is not a guarantee for every browser or private-browsing mode.

Types are compile-time hints; pass a type predicate as the second argument to
validate untrusted stored JSON:

The fallback overload trusts its generic type for parsed values; an explicit
type argument is a caller assertion and does not validate stored JSON.
`StoredValue.as.json<R>()` is also a caller assertion. Use the validator
overload or a versioned schema when values may be untrusted.

```ts
import { local } from "yvee";

const isSession = (value: unknown): value is { token: string } =>
  typeof value === "object" &&
  value !== null &&
  "token" in value &&
  typeof value.token === "string";

const session = local.get("session", isSession).value; // { token: string } | undefined
```

A validating `get` returns `undefined` when the entry is missing, unreadable or
fails the predicate. It leaves rejected entries in storage, so call `.remove()`
on the returned `StoredValue` to discard them. A function argument is always
treated as a validator, so use a non-function fallback with the two-argument
form.

### Versioned values

For validated values with explicit migrations, use versioned keys:

```ts
import { local } from "yvee";

const theme = local.versioned("theme", {
  version: 2,
  validate: (value): value is { dark: boolean } =>
    typeof value === "object" &&
    value !== null &&
    "dark" in value &&
    typeof value.dark === "boolean",
  fallback: () => ({ dark: false }),
  migrations: { 2: (previous) => ({ dark: previous === "dark" }) },
});

const preference = theme.get();
theme.set({ dark: true });
const stop = theme.watch(
  (change) => console.log(change.newValue),
  { scope: app.resources },
);
```

This reads `theme:v2`, or migrates `theme:v1` and saves `theme:v2`. Versions
start at 1. Migration entries are destination versions and run in sequence from
the newest existing older key. The final result must validate before it is
saved. Missing steps, final values rejected by `validate`, and failed storage
access or writes throw; older keys remain available. Existing unversioned keys
require an explicit application migration to `key:v1`. Fallbacks are validated
and are not automatically saved. `remove()` removes only the current version;
remove old keys too when permanently discarding a migrated value, since a later
`get()` can migrate them again. Versioning is an application schema convention:
it does not make browser storage secure, durable, or exempt from browser quota
and access policies.

### Remembered region state

Pages can opt in to remembering the last active region. Yvee keeps a copy in
memory for the current document and attempts to write it to `sessionStorage` so
it can be restored later in that tab. If session storage is missing, blocked,
or full, the in-memory copy still works for the current document but is lost
when that document goes away. This is best-effort navigation state, not durable
application data. Region `keepAlive` values are also held in memory and are not
persisted. See [Routing](routing.md) for the page options.

### Watching storage events

`local.watch(key, callback, { signal, scope })` and `session.watch` observe
native `storage` events, including a `key: null` event for another document's
clear. Changes contain raw `oldValue`/`newValue` strings. They do not update
local state or notify for same-document writes. Local storage events reach other
same-origin tabs; session storage events are limited to documents sharing the
tab's session storage area. These notifications do not synchronize a `State`,
merge concurrent writes or resolve conflicts; Yvee does not add a
`BroadcastChannel` layer. If multiple tabs update application data, the
application defines which tab/value wins and how to prevent feedback loops.
Stop the watcher explicitly or give it a scope or signal. Unit coverage is in
[storage migrations](../test/storage/migrations.test.ts); the cross-tab browser
fixture is [storage.spec.ts](../browser/storage.spec.ts).

## IndexedDB

For structured drafts, temporary caches and indexed records, use
`IndexedDatabase`, `Schema`, `t` and `DbRepository`. They are browser-only and do
not open a connection during module loading.

```ts
import { IndexedDatabase, Schema, t } from "yvee";

interface Note {
  id: number;
  title: string;
  category: string;
  done: boolean;
  createdAt: Date;
}

const schema = new Schema<Note>("notes", {
  id: t.serial().primary,
  title: t.text().notNull,
  category: t.text().index,
  done: t.boolean().default(false),
  createdAt: t.timestamp().defaultNow,
});

const db = await IndexedDatabase.open("client-app", 1, [schema], {
  onBlocked: () => console.info("Close older tabs to finish updating local storage."),
});
const notes = db.repository(schema);

const id = await notes.insert({ title: "First note", category: "work" });
const note = await notes.find(id); // Note | undefined; includes the generated id
await notes.update(id, { done: true });
```

`IndexedDatabase.open(name, version, schemas, options)` opens or upgrades a
database and returns repositories for registered schema objects. Call `close()`
to release the connection. `Schema<T>` declares one primary column, validation
defaults and indexes. `t` builds text, safe-integer, finite-number, boolean,
timestamp, structured-clone JSON and generated serial columns. `DbRepository`
provides `insert`, `put`, `find`, `findAll`, `findByIndex`, `count`, `update`,
`delete` and `clear`; each operation uses its own transaction.

Column rules validate and prepare rows written through repository helpers.
`find`, `findAll` and `findByIndex` trust records already stored in IndexedDB
and return them as `T` without revalidating. Validate records at the application
boundary if they may have been written by older or external code. `t.json()`
accepts structured-cloneable JSON values; it does not check an
application-specific object shape.

IndexedDB persists until explicitly deleted or evicted; closing it does not
expire temporary data. Register connections with `app.resources.own(db)`:

```ts
app.resources.own(db);
```

See the [IndexedDB guide](../src/core/indexeddb/README.md) for upgrades,
indexes and cleanup.

## Validated JSON requests

```ts
import { requestJSON } from "yvee";

const total = await requestJSON("/api/total", {
  signal: context.signal,
  validate: (value): value is number =>
    typeof value === "number" && Number.isFinite(value),
  retry: { attempts: 2, delayMs: 100 },
});
```

`requestJSON` forwards Fetch options, requires a validator and checks HTTP
status before parsing JSON. Non-success responses throw `HTTPError` with the
original `response`; JSON parse failures and validator errors propagate, and a
false validator result throws `TypeError`. Successful bodies must contain JSON.
Signals are forwarded, inherited from a `Request` when unspecified, and checked
before attempts and after body parsing. An optional `fetch` transport supports
tests and application adapters.

### Request failures and cancellation

`requestJSON` rejects on failure, with different outcomes for each stage:

- A non-success HTTP response rejects with `HTTPError`. It carries the original
  readable `response`; `body` is best-effort JSON parsed from a clone and is
  `undefined` when parsing fails. Its message uses a string `error` or
  `message` field from that body, or falls back to `HTTP <status> <statusText>`.
- A transport failure propagates the transport's error. With retries enabled,
  only `TypeError` transport failures on bodyless GET, HEAD or OPTIONS requests
  may be retried; an exhausted failure propagates.
- A successful response with invalid JSON propagates the JSON parser error.
  A parsed value rejected by `validate` throws `TypeError` with
  `Response JSON failed validation.` Neither failure is retried.
- The signal is forwarded to Fetch, inherited from a `Request` when
  `options.signal` is omitted, and checked before attempts, after transport and
  parsing, and during retry delays. When those checks observe an aborted signal,
  `requestJSON` throws its `reason` (the default is generally an `AbortError`).
  During Fetch or CSRF token minting, cancellation also depends on the
  transport honoring the forwarded signal.

Yvee does not impose a request timeout. Supply and manage an `AbortSignal` in
the application when cancellation is needed. For a bounded request, pass
`AbortSignal.timeout(milliseconds)` as `signal`; when `requestJSON` observes
that signal it throws its `TimeoutError` reason, while a caller abort keeps its
own `AbortError` or custom reason. Fetch cancellation still depends on the
transport honoring the signal. `requestForm` maps timeout and deliberate abort
to its normal failure result (`status: 0` when no response arrived), so use
`requestJSON` or inspect the error name when the distinction matters.
The timeout measures active time and may pause while a page is suspended or in
the back-forward cache; use an application-managed timer when a wall-clock
deadline is required. See the
[AbortSignal timeout reference](https://developer.mozilla.org/en-US/docs/Web/API/AbortSignal/timeout_static).

`requestForm` catches these failures and resolves to `{ ok: false, status,
error }`: HTTP failures use the response status and `HTTPError.message`; other
failures use the received response status when available, or `0` when no
response was received, and convert the thrown value to text. Therefore an abort
is not a separate result variant. A successful 204/205 resolves to
`{ ok: true, status, data: undefined }`; other successful JSON responses return
`data`, subject to the optional validator. Its `ok` flag is the only success
discriminator.

For opt-in failure telemetry, `requestJSON` accepts an experimental
`onDiagnostic` callback and `requestForm` accepts experimental
`diagnostics: true`. They report only `{ kind, status? }`, where `kind` is
`network`, `http`, `parse`, `validation`, `timeout`, `cancelled` or `other`, and
`status` appears only for an HTTP failure. CSRF token mint failures do not
report the mint response status as the protected request status. These safe
diagnostics omit URLs, headers, bodies, exception messages and causes; a
throwing callback is ignored. With diagnostics omitted, the thrown error and
form result shape are unchanged.

`HTTPError` and `requestForm` intentionally preserve raw server or transport
details for compatibility. Treat `HTTPError.message`, `.body`, `.response`, and
`requestForm.error` as caller-owned potentially sensitive data. Redact them
before external reporting or before displaying them in a user interface. Safe
diagnostics do not replace these raw errors or make forwarding them safe.
Application transition `onError` callbacks likewise receive the original error
and URL. Yvee's default transition console message uses a fixed label; redact
callback values before forwarding them to external reporting or logs.

Focused tests cover [request validation, retries and aborts](../test/network/request.test.ts),
[HTTP error bodies](../test/yvee/http-error-body.test.ts), and [non-throwing form
results](../test/yvee/request-form.test.ts). See the
[request implementation](../src/yvee/platform/request.ts) for the exact
catching and propagation behavior.

Retries default to zero. Up to five additional attempts are allowed for bodyless
GET/HEAD/OPTIONS requests, with a fixed, abortable delay by default. Network
`TypeError`s and 408/429/500/502/503/504 responses may retry; parsing and
validation never retry. Retry responses are cancelled before waiting. Other
methods reject a retry policy before sending. There is no automatic retry-after
policy or token handling outside the CSRF option below.

`JSONRequestOptions<T>` extends `RequestInit` with the required `validate`,
optional `retry`, optional `fetch` and optional `csrf`. `RequestRetry` has
`attempts` (0–5) and an optional `delayMs`. The `backoff: "exponential"` mode
is experimental: it uses `delayMs` as the base, doubles the delay per retry,
and caps it at `maxDelayMs` (default 30,000 ms). Full jitter is enabled by
default, choosing each wait uniformly from zero to the capped delay; set
`jitter: false` for deterministic exponential waits. The cap must be finite and
nonnegative, and a zero cap disables waiting. These experimental options do not
change the fixed-delay default or add retries for mutation requests.

### Request caching and optimistic mutations

Each `requestJSON` call runs the supplied request; Yvee does not deduplicate
requests or provide query keys, freshness, invalidation or a request-cache
retention policy. `RegionCache` only retains page-local region values when a
route opts into `keepAlive`; it is not a network response cache. `BrowserStore`
and IndexedDB are explicit persistence APIs, not request caches.

Yvee also does not apply optimistic mutations. An application that needs them
owns the snapshot, rollback and reconciliation policy: reconcile successful
mutations with the authoritative response, and prevent an older failed
mutation from rolling back a newer change. Scope cached or optimistic data by
the relevant user/account in the application. Add a shared query or mutation
layer only for a concrete use case that establishes its key, freshness,
invalidation, retention and concurrency requirements; these concerns are not
part of the base request helpers.

There is no built-in pagination or infinite-list helper. Applications define
their cursor/page contract, retention, cancellation and validation around
`requestJSON`; the framework does not deduplicate arbitrary application fetches.

### CSRF tokens

```ts
requestJSON("/api/items", {
  method: "POST",
  body: JSON.stringify({ title }),
  validate: (value): value is { id: number } =>
    typeof value === "object" && value !== null && "id" in value,
  csrf: true,
});
```

`csrf: true` reads the `csrf_token` cookie, then the content of a
`meta[name="csrf-token"]` tag, then mints a token from `GET /csrf` (accepting
`csrfToken` or `token` in the JSON response). In a browser, minted tokens are
cached for the document by endpoint, request origin and injected fetch
transport. On the server, each call mints independently so concurrent requests
cannot reuse another request's token. The token is sent in the `x-csrf-token`
header and, when the request has a JSON body, in the `csrfToken` field. A field
already present in the caller's body is never overwritten. Bodyless requests
only receive the header.

In a browser, the request target and token-mint endpoint must be same-origin by
default. To use a cross-origin target or mint endpoint, explicitly list each
approved origin in `csrf: { allowedOrigins: [...] }`; only the normalized
origin is checked. For example, `https://api.example.test` allows URLs at that
origin, not another port or a different subdomain. The option accepts origins
only, optionally with one trailing slash, without credentials, other paths,
queries or fragments. Relative browser URLs resolve against the document's
base URL and are checked and sent as that same absolute URL. Origin checks
happen before token sources are read or a request is sent.

CSRF-enabled requests and token-mint requests use `redirect: "manual"` and
reject redirects rather than forwarding a token to a destination that was not
checked. If you inject a custom `fetch`, it must honor the Fetch `redirect`
option; a transport that follows redirects on its own can disclose the token
before Yvee receives the response. Non-CSRF requests keep normal Fetch redirect
behavior.

Without a browser page origin (for example, in server-side code), CSRF requests
need an explicit `allowedOrigins` list. The request target and any mint endpoint
must be absolute URLs whose origins are listed; relative URLs are rejected
because there is no trusted base origin to resolve them against. The server
must also be able to reach the mint endpoint. Without `document`, the cookie
and meta sources are skipped. `endpoint: false` disables minting, but does not
disable request-origin validation. Disabling minting without a readable token
rejects with `TypeError` before the target request is sent. Mint failures are
not cached.

Override the token field and header, or mint endpoint, with
`csrf: { header, field, endpoint }`; `endpoint: false` disables minting.
`header` defaults to `x-csrf-token`, `field` to `csrfToken` and `endpoint` to
`/csrf`. The cookie → meta → mint source order and the no-overwrite behavior for
an existing body field are unchanged. Origin checks are a client-side
defense-in-depth measure: the application/server remains responsible for
authentication and authorization, CORS, cookie attributes, and verifying the
CSRF token.

### Reading cookies

```ts
import { readCookie } from "yvee";

const token = readCookie("csrf_token"); // string | undefined
```

`readCookie(name)` splits `document.cookie`, matches the exact cookie name, and
decodes the value once. It returns `undefined` when the cookie is absent or
`document` is unavailable (server rendering). Malformed percent-encoding returns
the raw value instead of throwing.

### Form submissions

```ts
import { requestForm } from "yvee";

const result = await requestForm<{ id: number }>("/api/items", {
  data: { title },
  csrf: true,
  validate: (value): value is { id: number } =>
    typeof value === "object" && value !== null &&
    "id" in value && typeof value.id === "number",
});

if (result.ok) console.log(result.data?.id);
else console.error("Could not save item.");
```

`requestForm` posts `data` as JSON or a raw `body` such as `FormData`, reusing
`requestJSON` (including `csrf`). It never throws. Failures resolve to
`{ ok: false, status, error }` using the server's `{ error }`/`{ message }` text
when present; network failures report status `0`. A 204/205 success has no
`data`. With `validate`, parsed JSON is checked by the supplied predicate.
`validate` is optional; without it the parsed JSON is asserted as `T`, not
runtime-validated. The generic type alone does not establish the response shape.
`body` takes precedence over `data`, and the method defaults to `POST`.
The server-provided `result.error` may contain sensitive details. Keep user
messages generic or map known application error codes to local text; redact
before logging or forwarding this value. The example deliberately reports a
fixed message instead of displaying or logging `result.error`.

This is the result of one form operation; it does not retain prior data or
provide an idle/success/error/refresh state model. The application decides how
to represent those states and whether to keep an earlier result while a new
submission is pending. The [focused form tests](../test/yvee/request-form.test.ts)
cover success, HTTP and network failures, validation and empty success bodies.

Server rendering has a separate result contract: `renderer.withStatus(request)`
resolves to `{ html, status, reason? }`, where `status` is the HTTP status for
that render. It does not describe client-side request or loading state. See the
[server rendering guide](rendering.md#server-rendering),
[renderer implementation](../src/yvee/rendering/server.tsx), and
[guard status tests](../test/yvee/guards.test.ts).

### HTTP errors

`HTTPError` exposes `body?: unknown`, parsed from a clone of the response when
the error is constructed, so the original `response` remains readable. The
message is an explicit constructor message, then a string `error` or `message`
field on the parsed body, then `HTTP <status> <statusText>`. Non-JSON error
bodies leave `body` undefined.

## WebSockets

`SocketHub` owns WebSocket connections for an app. `SocketController` is the
base route controller with lifecycle callbacks, JSON sending and typed message
handling.

```tsx
import { SocketController, socketRoute } from "yvee";

@socketRoute("/chat")
class ChatSocket extends SocketController {
  override open() {
    this.onMessage<{ text: string }>(
      (message) => console.log(message.text),
      { validate: (value): value is { text: string } =>
          typeof value === "object" && value !== null && "text" in value },
    );
  }
}

app.register(ChatSocket);
const controller = app.socket.load("/chat", { signal: app.resources.signal });
controller.sendJson({ text: "hello" });
```

`controller.send(value)` serializes and sends a frame immediately when the
socket is open, and otherwise queues it in FIFO order until the connection
opens. The `open` hook runs first, then the queue flushes, so a join frame sent
from `open` reaches the server before frames queued earlier. Queued frames
flush exactly once on open, including after a retry reconnect. `send` never
throws: serialization and native send failures are logged, and frames sent
after the hub disposes the controller are dropped. The queue is unbounded while
waiting, so avoid producing frames faster than the connection can open.
`sendJson(value)` stays fire-and-forget: it drops the frame unless the socket
is open at call time.

Queue flush means a frame was handed to the browser's WebSocket; it is not a
server acknowledgement. Yvee does not provide durable delivery, exactly-once
delivery, message IDs or application-level replay. If an application needs to
know whether a server applied a message, define acknowledgements and
idempotency in its own protocol.

`controller.state` is a reactive `IStateful<"connecting" | "open" | "closed">`,
bindable like `app.loading`. It starts `"connecting"`, becomes `"open"` when
the native socket opens (flushing queued frames), and `"closed"` when the
socket closes or the hub disposes the controller; a retry moves it back to
`"connecting"`.

```ts
controller.send({ text: "queued until open" });
controller.state.value; // "connecting" | "open" | "closed"
```

`SocketHub.load(path, options)` accepts relative paths and HTTP(S)/WS(S) URLs,
matches the URL pathname against socket routes, converts HTTP to WS and HTTPS to
WSS, and preserves explicit `ws:`/`wss:`. It reuses an existing controller for
the same load key, including during backoff. Options belong to the first load;
`unload(path)` or `closeAll()` explicitly ends ownership and removes callbacks.
Aborting a load's signal cancels the connection and pending retry timer.

Sockets do not retry by default. Opt in with
`retry: { attempts: 3, delay: 250, maxDelay: 30000 }`. `attempts` is the maximum
number of consecutive reconnects; a successful open resets the budget and
backoff. Backoff doubles and is capped. An optional synchronous
`shouldRetry(event, retryNumber)` predicate receives the native close event and
the upcoming 1-based retry number; returning false ends the load. For example,
`shouldRetry: (event) => event.code !== 1008` stops on policy violations.
A predicate that throws is reported and ends the load. Invalid policies throw before connecting. Initial
constructor errors propagate; reconnect-constructor failures are reported and
end the load. Disposing a hub removes listeners before closing sockets, so late
native close events do not call disposed application hooks.

`controller.onMessage(handler, { validate, onError })` parses JSON text frames,
optionally validates the parsed value with a type predicate, and awaits the
handler. `onError(error, phase, event)` distinguishes `parse`, `validation` and
`handler` failures. Without it, `controller.messageError` reports the error.
The explicit `onError` callback receives the original error and message event,
including the raw frame payload. Yvee's default console reporter uses a fixed
label and omits both. Treat callback values as caller-owned potentially
sensitive data and redact them before external reporting or logging.
Ordinary messages still reach the raw `message` hook. A generic type argument
without a validator is an application assertion, not runtime validation. Async
socket callback failures are caught and reported; they are never treated as JSON
parse failures.

## Event streams

`eventStreams(url, handlers, { signal, withCredentials })` creates a dedicated
EventSource and returns it. Its `close()` removes registered callbacks and abort
listeners, then closes the source exactly once. It uses native SSE reconnection
until close/abort; it does not add another retry loop. Server-supplied SSE retry
intervals follow native EventSource behavior. Message payloads are raw events;
validate their data in application code. Yvee does not add message buffering or
deduplication; resume and replay behavior follows the server's event IDs and
the browser's native EventSource implementation. Make handlers idempotent or
deduplicate in the application if a repeated event would be harmful. Handler
errors follow native event semantics.

```ts
import { eventStreams } from "yvee";

const stream = eventStreams("/events", {
  message: (event) => console.log(event.data),
}, { signal: app.resources.signal });

// Later:
stream.close();
```

`EventStream` remains available for deliberate connection sharing. Each owner
removes only its callbacks; the final owner closes the shared source. Conflicting
credentials for the same shared URL throw. Use the owner's `close()`, rather than
closing its public shared `.stream` directly. The convenience `eventStream` is
deprecated in favor of `eventStreams` for dedicated connections; its historic
credentials default remains `true`. Dedicated `eventStreams` defaults to `false`.

## Apply browser preferences after hydration

Keep the first client render consistent with the server: initialize reactive
state from request/URL data or an explicit server bootstrap value. After the
initial `app.render()` completes, read browser-only preferences and apply them
to that state. This lets hydration adopt the same markup before a browser
preference changes the view. Validate persisted data; a generic reconciliation
policy remains application-owned.

```ts
import { local, State, Yvee } from "yvee";

interface Preferences {
  theme: "light" | "dark";
}

const isPreferences = (value: unknown): value is Preferences =>
  typeof value === "object" && value !== null && "theme" in value
  && (value.theme === "light" || value.theme === "dark");

const preferences = State<Preferences>({ theme: "light" });
const app = new Yvee({ id: "preferences" });
// Bind `preferences` into the app's initial view with the server-side default.

// Run on a page with a matching <main id="preferences"> after server markup is present.
await app.render();
const saved = local.get("preferences", isPreferences).value;
if (saved !== undefined) preferences.value = saved;
```

## Related

- [API reference: browser storage, IndexedDB and network](api-reference.md#browser-storage-indexeddb-and-network)
- [State: resource ownership](state.md#resource-ownership)
- [IndexedDB guide](../src/core/indexeddb/README.md)

### Cross-tab session hints

For an application-owned session, see the executable [session reconciliation recipe](../examples/session-reconciliation/index.ts). After a successful local session change, publish an app-chosen non-secret, changing token with `publishSessionChange`. Other tabs treat the storage event only as a hint to perform their own read-only server check; it is not authentication or a guaranteed delivery mechanism. The app owns the storage key, identity, revision, endpoint, error classification, synchronous local clear, and any navigation. Increment the revision for every local replacement, including a re-login as the same user. Mount the recipe only in the browser and dispose it with the app. If storage access is blocked, focus and visible-page events still provide a best-effort refresh. Transient check failures leave local state intact; server authorization remains authoritative.
