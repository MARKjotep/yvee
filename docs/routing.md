# Routing

Yvee routes are page classes. A page declares a path, optionally fetches data,
and returns head and body content. The same route table is used by the browser
app and by the server renderer.

Related guides: [State](state.md) for page state, [Rendering](rendering.md) for
head and SSR, and the [guard design notes](guard-design.md) for additional
guard design context.

## Pages and routes

Use `@route(path)` (or its alias `@page(path)`) on a page class, then pass the
class to `app.register()`:

```tsx
import { Page, Yvee, dom, route } from "yvee";

@route("/users/:id")
class UserPage extends Page<{ name?: string }> {
  override async fetch() {
    return { name: `User ${this.params.id}` };
  }

  override head() {
    return <title>{this.data.name ?? "User"}</title>;
  }

  override body() {
    return <main><h1>{this.data.name ?? "Loading user"}</h1></main>;
  }
}

const app = new Yvee({ id: "app-root" });
app.register(UserPage);
await app.render({ id: "app-root" });
```

Named segments such as `:id` capture the raw pathname text into `this.params.id`. A page also has
`url`, `path`, `data`, `status`, `error` and its own `resources` disposal scope.
`fetch(context)` receives the parsed URL, string params, request data, an abort
signal and the page's `resources`.

Routes are registered when the decorated class is passed to `app.register()`.
`app.route(path)` and `app.error(status, controller)` are also available for
programmatic registration.

### Route patterns and matching

Route declarations are validated before registration normalization. They get a
leading slash, repeated slashes collapse to one, and one trailing slash is
removed (except for `/`). Declarations cannot contain query or hash delimiters,
whitespace, controls or backslashes. A query or hash on a request is discarded
before path matching. The app base path keeps its separate normalization rules.

A segment written as `:name` captures one non-empty path segment. Names may
contain ASCII letters, digits and underscores, including a leading digit, and
must be unique within the pattern. Captured values are raw pathname text: for
example, `%2F` and malformed `%` escapes remain unchanged. Decode values once
at an application boundary if decoded data is needed, and handle malformed
input there. Other segments are exact literal text; `*` is a literal asterisk,
not a wildcard. Static Unicode declarations must use the percent-encoded
spelling present in `URL.pathname`. Matching is case-sensitive and checks the
whole pathname. It removes at most one trailing slash before matching, then
allows one more: non-root routes accept zero, one or two trailing slashes;
root accepts `/`, `//` and `///`, while `////` misses. Internal repeated
slashes are preserved during matching. There are no optional parameters,
catch-all segments or automatic specificity sorting.

Matching checks routes in registration order and returns the first matching
route for the requested transport (`page` by default, or `socket`). A parameter
route registered before an overlapping literal route can therefore match first.
Duplicate registration is rejected when the normalized path and transport are
both the same; a page and socket route may share a path.

### Regions are view structure, not URL routes

Nested layouts and nested URLs are separate concepts. `regionTree()` flattens
nested view declarations into region IDs, and `regionLevel()` can add a shared
chrome around a level's default view and its child views. These levels are
rendered inside one page; they do not add path segments or register routes.
The active region is selected through the page's configured query parameter,
so changing a region can keep the page shell mounted while the view changes.
The [API reference](api-reference.md#app-page-and-routing) lists the `Page`
region settings. With `rememberRegion` enabled, a page built by `regionTree()`
also remembers the last composite view selected for each level: an in-app link
to the bare level id (for example `?tab=analytics`) reopens the last view the
user chose (for example `?tab=analytics%2Fretention`). Explicit composite ids
still win, and the browser writes the resolved composite into the address. A
fresh document load and browser history traversal render the URL as written, so
SSR keeps using the level default for a bare level id.

### Async route loading and readiness

Guards decide whether to enter a route before `Page.fetch` runs. The fetch
callback receives the target URL, raw string params, page data, a
page-lifetime `AbortSignal`, and its disposal resources. It settles before the
new body/head is committed. Yvee stages route stylesheets and waits for them
before swapping the page head; a newer navigation cancels the older route work
and prevents stale content from committing. Redirects re-enter the normal
route/guard flow. A thrown `Response` with status 400 or higher selects that
error page; other failures select the 500 page. See [error pages](#error-pages).

`app.loading` reports browser startup and route navigation for the whole app.
For per-route loading UI or retained data, keep state in the application. Yvee
does not set a default timeout: if a fetch never settles and there is no newer
navigation, loading can remain pending. An application that needs a deadline
can combine the route signal with its own timeout and pass the result to its
transport:

```ts
import { Page, type PageFetchContext } from "yvee";

class AccountPage extends Page<{ account?: unknown }> {
  override async fetch({ signal }: PageFetchContext<{ account?: unknown }>) {
    const requestSignal = AbortSignal.any([signal, AbortSignal.timeout(8_000)]);
    const response = await fetch("/api/account", { signal: requestSignal });
    if (!response.ok) throw new Response(null, { status: response.status });
    return { account: await response.json() };
  }
}
```

Timeouts and cancellation are cooperative: custom transports must honor their
signal. Choose a deadline suitable for the application and runtime; Yvee does
not impose one or guarantee that unrelated asynchronous callbacks stop when
aborted.

## Base paths

Pass a `base` to scope every route under a deploy prefix:

```ts
const app = new Yvee({ base: "/my-project/", history: true });
app.register(HomePage, AboutPage);
```

The base is normalized (leading, repeated and trailing slashes) and included in
generated route patterns and in the document's `<base>` element. The host must
serve the app entry for every nested route URL under that base if direct visits
and browser refreshes should work there. For example, an app deployed at
`/my-project/` needs the host to serve its entry for `/my-project/users/42`;
`base` scopes Yvee's routes but does not configure that host fallback. Asset
URLs are emitted by your bundler or HTML template and must use the same deploy
prefix.

By default the app references a module script at `./index.js` relative to its
base. Set `client` to a directory (resolving to its `index.js`) or to an
explicit JavaScript file URL:

```ts
new Yvee({ base: "/my-project/", client: "/my-project/client.js" });
```

## Browser route history

Browser history is enabled by default. `app.history.navigate(path, state?)`
adds a browser history entry for an in-app navigation, while
`app.history.replace(path, state?)` replaces the current entry. The optional
`state` is an object stored with that entry. `app.history.back()` and
`app.history.forward()` ask the browser to traverse its history; Yvee handles
the resulting `popstate` and updates the displayed route. Browser Back and
Forward also work with intercepted in-app links. A fragment-only route change
keeps the current page mounted, and browser traversal restores the selected
entry rather than adding another one.

For example, call `app.history.navigate("/users/42", { source: "search" })`,
`app.history.replace("/users/42?tab=activity")`, `app.history.back()` or
`app.history.forward()`.

### Guarding departure from a page

An active page may implement `pageWillLeave(context)` to decide whether an
in-app full-route request should proceed. Return nothing or `{ kind: "allow" }`
to continue, `{ kind: "stop" }` to keep the page, or a guard redirect to
request another destination. A thrown error also stops the request and reaches
`app.onError`. The hook runs before the destination's guards and loading.
`context.from` and `context.to` are URL snapshots, `params` is a copy of the
current page's route parameters, `data` is the page's own data, and `signal`
aborts when a newer request supersedes the decision. Redirected full routes run
the hook again, with the usual bounded redirect limit and `returnTo` support.

The hook covers intercepted links, `navigate`, `replace`, and direct URL-state
requests. It does not run for region or fragment changes, initial rendering,
direct document loads, or browser Back and Forward. Browser traversal follows
the existing `popstate` flow and cancels a pending app request; use app-owned
draft persistence if a draft must survive traversal or document unload.

Refreshing or opening a deep link such as `/users/42` sends that URL to the
host before Yvee runs. Configure the host to serve the app entry for the app's
route URLs (a history fallback); setting `base` alone does not configure this
host behavior. Without that fallback, a direct request may return the host's
404 instead of starting the app.

Set `history: false` to disable Yvee's browser-history integration. In-app
navigation can still render routes, but Yvee does not push or replace address
bar entries or listen for `popstate`, so browser Back and Forward cannot restore
those app navigations. This option does not turn paths into hash routes. On
`app.dispose()`, Yvee removes its navigation listeners and restores the
browser's previous scroll-restoration setting.

### Embedded WebViews and URL schemes

Yvee uses the browser URL and History API for path-based navigation. The
containing WebView or host app must allow the app's document URL and route URLs
to work together, including serving the app entry for direct route loads. Yvee
does not configure native WebView navigation policies or provide a separate
hash-router mode. On `file:` URLs it skips History API writes; in-app route
state can still change and same-page fragments can still scroll to anchors.
These `file:` and anchor behaviors are covered by
[`yvee-hash-navigation.test.ts`](../test/yvee/yvee-hash-navigation.test.ts).

The browser history and deep-reload cases are exercised with Playwright's
Chromium, Firefox and WebKit projects in
[`history.spec.ts`](../browser/history.spec.ts). Playwright WebKit coverage is
evidence for that test target only; it does not certify Safari, iOS or Android
WebViews, or every embedded WebView URL scheme and navigation policy. Test the
actual WebView configuration your app ships with.

## Guards

Guards run before page fetch, body and head work. A guard receives a context
with the destination URL, route params, page, app, request data, a navigation
signal and a `server` environment flag. It can allow, stop or redirect:

```ts
type GuardResult =
  | void
  | { kind: "allow" }
  | { kind: "stop" }
  | { kind: "redirect"; to: string; replace?: boolean; returnTo?: boolean | string };
```

The runner invokes app-level guards first, then guards attached to the page
class. Within either group, guards run in declaration order; `@use(...)` keeps
the order written in its argument list. `allGuards(...)` applies the same
sequential, first-stop-or-redirect rule to its members. `void` and `allow`
continue. The runner checks the transition signal before and after each guard,
so an abort rejects the load even if the guard returns `allow`. Pass
`context.signal` to asynchronous work that supports cancellation. If a newer
navigation aborts an older one, a late guard rejection remains part of that
stale load; it does not replace the newer page. The tests cover [guard order
and signal sharing](../test/yvee/yvee.test.tsx), [guard cancellation and
short-circuiting](../test/yvee/guards.test.ts), and [stale navigation
rejection](../test/yvee/navigation-race.test.tsx).

In the browser a stop or redirect controls navigation. During server rendering a
stop is not an exception: `withStatus()` renders the app's 403 error page (or the
built-in failure page) inside the app shell with `<body data-error="403">` and
resolves `{ status: 403, html, reason: "guard-stop" }`. A redirect is followed
internally and the target page renders; `allow`, `void` and other continuing
decisions render the requested page normally. The `reason` field appears only on
guard-stopped server results.

`withStatus()` returns the rendered HTML and status for the host adapter. The
adapter must use that status on its HTTP response; Yvee does not create an HTTP
response or send a redirect status and `Location` header for a guard redirect.
Because a guard redirect is followed internally, the returned status and HTML
belong to the final rendered target. The `<body data-error="...">` marker is
HTML state and is distinct from the HTTP status; use the result's `status` for
the response. See [server rendering](rendering.md#server-rendering) and the
[server status tests](../test/yvee/withStatus-normalization.test.tsx).

Create reusable guards with `createGuard()` and attach them with `@use(...)` or
for the whole app with `app.use(...)`:

```tsx
import { Page, createGuard, dom, route, use } from "yvee";

const signedIn = createGuard(() => () => ({ kind: "allow" as const }));

@route("/account")
@use(signedIn())
class AccountPage extends Page {
  override body() {
    return <main><h1>Account</h1></main>;
  }
}
```

### Preserving the rejected URL

Set `returnTo` on a redirect to carry the URL the guard rejected. `true` appends
the current request URL (`path + search + hash`) as an encoded `returnTo` query
parameter; a string appends that explicit value instead. Redirects that omit
`returnTo` render exactly like today's bare redirect:

```ts
import type { Guard } from "yvee";

const accountGuard: Guard = ({ data }) =>
  data.signedIn === true
    ? { kind: "allow" }
    : { kind: "redirect", to: "/login", returnTo: true };
```

An anonymous visit to `/account?tab=billing#invoices` redirects to
`/login?returnTo=%2Faccount%3Ftab%3Dbilling%23invoices`. The target's own query
and hash are kept, and the framework resolves the parameter in the guard runner,
so both client navigation and server rendering follow the annotated target.

Guard redirects are followed as app navigations and are bounded to ten redirects
per chain. Their `to` value is parsed as a Yvee URL: if it is an absolute URL,
its origin is discarded and only its path, query and hash are used inside the
current app. Guard redirects therefore do not navigate the browser to an
external origin. `readReturnTo()` accepts a path beginning with exactly one
`/`, with optional query and hash, and returns `undefined` for schemes,
network-path references, backslashes, controls or malformed percent encodings.
It is an in-app destination helper. If an application needs to send users to an
external destination, validate it against a separate, explicit application-owned
origin allowlist and never navigate using raw query data.

Read the value back in the login view and fall back when it is absent:

```ts
import { readReturnTo } from "yvee";

const returnTo = readReturnTo(window.location.href) ?? "/account";
```

`readReturnTo()` accepts a redirect target string, a `URL`, or a parsed
`YveeURL` and returns the query-decoded value or `undefined`. Percent escapes in
the destination itself remain encoded, including encoded slashes. Pass the
returned destination directly to navigation without decoding it again.
`buildReturnTo(url, to)`
builds the same target by hand when a guard cannot return a redirect object. Its
first argument must be a parsed `YveeURL` (such as the guard context's `url`),
with string `path`, `search`, and `hash` fields; malformed inputs throw a `TypeError`.
Only navigate to paths you trust; a `returnTo` value comes from the URL.

### Built-in guards

Guard helpers are exported from `yvee` and implemented in `src/yvee/guards/`:

- `requireGuard(predicate, fallback)` allows a route when a sync or async
  predicate passes; otherwise it stops or returns your redirect.
- `allGuards(...guards)` evaluates in order and short circuits at the first stop
  or redirect.
- `whenGuard(predicate, guard)` runs a guard conditionally.
- `paramsGuard(validators, fallback)` validates required route parameters before
  the page loads.

```ts
import { allGuards, paramsGuard, requireGuard } from "yvee";

const validId = paramsGuard({ id: (value) => /^\d+$/.test(value) });
const featureEnabled = requireGuard(
  ({ data }) => data.featureEnabled === true,
  { kind: "redirect", to: "/" },
);

app.use(allGuards(featureEnabled, validId));
```

Register parameter guards on the routes that actually have those parameters.
The guard runner checks the transition abort signal before and after each guard.
Async work in guards should also receive `context.signal`.

Authentication and permission predicates should use your application's session
data. Browser guards control navigation; protect server endpoints separately.
The [authentication example](../examples/README.md) shows request-owned identity
without a prescribed session format.

### Browser or server

`isClient` is exported from `yvee` as a module-scope boolean: `true` only when a
global `window` exists. It is evaluated safely, so importing it during server
rendering or in Bun never throws:

```ts
import { isClient } from "yvee";

if (isClient) {
  // Browser-only helpers such as document storage are available.
}
```

Guard contexts also carry `server`: `true` when guards run without a browser
(server rendering or Bun) and `false` during client-side navigation. The guard
runner always populates it, so guard code can branch without touching globals:

```ts
import type { Guard } from "yvee";

const clientOnly: Guard = ({ server }) =>
  server ? { kind: "stop" } : { kind: "allow" };
```

Client guards are destination entry checks. Unsaved-change departure checks,
session readiness and active-route revalidation are future design work
described in [guard-design.md](guard-design.md).

## Error pages

Associate a controller with an HTTP error status with `@error(status)` and
register it like any other page:

```tsx
import { Page, dom, error, route } from "yvee";

@error(404)
class NotFoundPage extends Page {
  override body() {
    return <main role="status">Nothing here.</main>;
  }
}

app.register(NotFoundPage);
```

`MissingPage` and `FailurePage` are the default 404 and 500 controllers. Register
your own page for a status to override them; a registered 403 page is used for
server guard stops. The server renderer exposes the status through
`withStatus()`; see [Server rendering](rendering.md#server-rendering).

When a page's `fetch`, `head` or `body` work fails, Yvee renders the matching
error controller: a thrown `Response` with status 400 or higher selects that
status, and other failures select 500. The error page receives the original
failure as `page.error` and the selected status as `page.status`. Guards on the
error page still run. If rendering that error page also fails, loading rejects
with an `AggregateError` containing the original failure and the error-page
failure; a request abort rejects with its abort reason. See [SSR failure and
cleanup behavior](rendering.md#ssr-request-ownership).

Server-rendered error pages carry `<body data-error="<status>">`. Hydration reads
that marker as a load hint and preserves it on error pages, so clients and tests
can key off `document.body.dataset.error` after mount. Success pages have no
`data-error` attribute, and a committed client-side navigation keeps the marker
in step with the current page status.

### Rejected route and region modules

If a route or initially selected region module rejects while Yvee is loading a
page, Yvee renders the configured 500 page, or the default
`FailurePage` (`This page could not be loaded.`). It reports the original
failure and target URL through `app.onError`. A rejected region switch is
reported through the same callback; the currently displayed page remains in
place. Yvee does not automatically retry the import or reload the document.
The configured error page owns any user initiated recovery action, such as
offering a refresh.

After a deployment removes an older lazy chunk, an open document can continue
requesting that chunk and reach the failure page. A fresh document request can
load the current entry and its chunks. An app may offer a link to the target
URL supplied to `app.onError`, including its query and fragment, so the user
can retry that destination in a fresh document. Configure the host to serve
the current app entry for nested routes under the app base. A document
navigation discards unsaved in-memory state, so preserve drafts before offering
that action when needed.

Dynamic import errors do not portably expose the failed asset's HTTP status.
An arbitrary `TypeError` can also come from other failures, so apps should use
deployment-specific evidence before treating an import rejection as a purged
chunk or triggering an automatic reload. Bound any automatic retry across
document loads to prevent a reload loop.

This handling starts only after the Yvee client entry has loaded and started.
If that entry itself cannot load, Yvee cannot render its fallback or call
`app.onError`; the host or document must handle that failure. A 500 fallback
also does not recover a page request that hangs without rejecting. Deployment
systems remain responsible for serving a consistent build and retaining old
hashed chunks for any relevant HTML cache or active-session window. Yvee does
not provide stale-bootstrap detection or guarantee a retention interval.

## Inspecting routes

`app.listRoutes(transport?)` returns the registered route entries. `app.listPaths()`
returns page paths with parameter names as sample values, and is intended for
static HTML export:

```ts
for (const path of app.listPaths()) {
  console.log(path); // "/", "/about", "/users/id", ...
}
```

See [Saving route HTML](rendering.md#saving-route-html) for a full example.

Static export writes the HTML generated for each path; it does not make
request-time guard decisions. Authorization and redirects that depend on the
incoming request require a server that runs the renderer for that request. An
exported file also does not set an HTTP status on its own. The static host
chooses which file or fallback document to serve for a deep link and what HTTP
status to return when no exported file matches. A host fallback can return the
app entry for client-side routing, while a host-level 404 is a separate outcome
from Yvee's rendered `MissingPage` (which can produce a 404 status through
`withStatus()`).

## SPA route focus and announcements

For a new route without a saved history position or matching fragment target,
Yvee scrolls to the top. A matching fragment target is scrolled into view.
Back and Forward restore the saved scroll position for the selected history
entry. A same-page fragment change keeps the current page mounted and scrolls
the target without running route guards or page loaders.

After a successful client-side route commit, Yvee focuses the first
`[data-yvee-focus]` element, otherwise the first `h1`, otherwise the app root
(unless it is `body`). A hash target inside the app takes precedence. Headings
receive a temporary `tabindex="-1"` for programmatic focus and return to their
original markup after blur. The initial page load leaves focus where the browser
placed it. A polite, atomic status region announces the committed document
title.

A same-page fragment change only scrolls to its target; route-commit focus and
title announcements run when a page transition commits. The target focus rule
applies when the URL fragment is part of a page transition.

When `prefers-reduced-motion: reduce` is active, framework route scrolling
temporarily overrides CSS smooth scrolling so position changes happen without
motion. Framework navigation does not animate the page transition.

For frequently edited large collections, bind row values separately so one
change only updates its row:

```tsx
const labels = records.map((record) => State(record.label));
return <ul>{labels.map((label) => <li>{label}</li>)}</ul>;
```

Updating one state in this list retains its `<li>` nodes. Updating a single state
that contains the whole rendered list replaces that bound region's children.

## Experimental typed route definitions

`defineRoute(path)` reuses an existing route path for registration and URL
building. It normalizes the path with the same rules as `RouteBook` and checks
the current `:name` segment grammar when called:

```ts
import { defineRoute, Page, Yvee } from "yvee";

const accountRoute = defineRoute("/accounts/:account_id");
class AccountPage extends Page {}

const app = new Yvee();
app.route(accountRoute.path)(AccountPage);
const accountUrl = accountRoute.to({ account_id: 42 });
```

`defineRoute`, `RouteParamNames`, `RouteParams` and `DefinedRoute` are
**experimental** and outside the stable API inventory. The builder checks required parameter names
and accepts `string | number` values at compile time, then URL-encodes them
using `interpolate`'s behavior. `interpolate` encodes each supplied value once.
`YveeURL.path` and `toURL()` preserve the parsed `URL.pathname`, including
percent escapes and repeated slashes; `normalizePath()` remains for app-base
and presentation uses and must not be used to derive a route match key. Route
parameters remain raw strings at runtime; the builder does not check that a route is registered or validate page data
schemas. Append query strings and fragments in the caller, for example
`accountRoute.to({ account_id: 42 }) + "?tab=details#activity"`.

## Related

- [API reference: app, page and routing](api-reference.md#app-page-and-routing)
- [API reference: guards](api-reference.md#guards)
- [Rendering](rendering.md)
- [State](state.md)
