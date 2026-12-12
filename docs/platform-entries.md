# Browser and server app entries

Yvee keeps its package root, `yvee`, as the compatibility entry for existing
applications. New apps can opt into `yvee/browser` or `yvee/server` to load the
platform app surface they use. Both entrypoints share the same `Page`, route,
guard, state and DOM runtime identities as the root, so decorated page classes
and helpers can be shared across entries.

Automatic TSX remains configured with `jsx: "react-jsx"` and
`jsxImportSource: "yvee"`. The JSX runtime is a separate package export; do not
change `jsxImportSource` to a platform subpath.

Let the compiler import from `yvee/jsx-runtime` and `yvee/jsx-dev-runtime`.
Both expose only `Fragment`, `jsx`, `jsxs` and `jsxDEV` at runtime. Their
declarations share the root type file, so an editor may suggest names that
are not runtime exports. Import application values such as `State` from
`yvee` or the appropriate platform entry, not the JSX subpaths.

## Keep the root API or opt in

Existing code can keep its imports and constructor. There is no migration
requirement just to adopt a newer package version:

```tsx
import { Page, Yvee, route } from "yvee";

@route("/")
class HomePage extends Page {
  override body() {
    return <main>Still using the compatible root app</main>;
  }
}

const app = new Yvee({ id: "app-root", history: true });
app.register(HomePage);
const render = app.render(); // Existing callable and promise-compatible API.
void render;
```

The root `Yvee` retains its browser and server behavior, callable and thenable
`render()`, `.app` and `.withStatus()` renderer helpers, and SocketHub. Its
constructor continues to accept `base`, `history`, `id`, `client` and `index`.

## Browser app

Use `BrowserYvee` when the app is mounted and navigated in a browser. It has
explicit startup: your application loads its browser entry script and calls
`mount()`. The resolved function disposes that mount; `dispose()` also ends the
app's browser runtime. When the host already contains matching server-rendered
markup, `mount()` adopts it by default. Its optional mount settings are `id`,
`data`, `class`, `hydrate` and `nonce`.

```tsx
import { BrowserYvee, Page, route } from "yvee/browser";

@route("/")
class HomePage extends Page {
  override body() {
    return <main>Browser app</main>;
  }
}

const app = new BrowserYvee({ base: "/", id: "app-root", history: true });
app.register(HomePage);
const unmount = await app.mount({ hydrate: true });
unmount();
```

Browser constructor options are `base`, `id` and `history`. The instance also
exposes browser URL and loading state, navigation history, writable resources,
optional `onError`, `mount()` and `dispose()`. It does not inject a client script
into the document; load that script from your application or server template.

## Server app

Use `ServerYvee` to render a request and obtain HTML with the corresponding
status. `server()` returns a request renderer whose `withStatus()` method
returns `{ html, status, reason? }`; `renderHTML(url, options?)` is a shortcut
that returns only HTML. Each request can supply its URL, data, error, nonce and
abort signal. Renderer options can provide a response class, data, ID, or a
`dataFactory`; register factory resources with `onDispose()` so they are
released after success, failure or abort.

```tsx
import { Page, ServerYvee, route } from "yvee/server";

type Session = { user: string };

declare function loadSession(): Promise<{ user: string; close(): void }>;

@route("/")
class HomePage extends Page<Session> {
  override body() {
    return <main>Hello, {this.data.user}</main>;
  }
}

const app = new ServerYvee<Session>({
  base: "/",
  id: "app-root",
  client: "/assets/client.js",
  index: "/assets/app.css",
});
app.register(HomePage);

const render = app.server({
  dataFactory: async ({ onDispose }) => {
    const session = await loadSession();
    onDispose(() => session.close());
    return { user: session.user };
  },
});
const result = await render.withStatus({ url: new URL("https://example.test/") });
void result;
```

Server constructor options are `base`, `id`, `client` and `index`; `client`
sets the browser entry URL in the default head, and `index` adds the configured
asset to that head. `ServerYvee` does not mount browser code. A consuming server
framework decides how to send the returned HTML and status in its response.

### Bun HTTP adapter

For a Bun server, serve the built asset directory as a static route and use the
server renderer as the fallback for page URLs. Forward the request URL and
signal, and preserve the renderer's status:

```tsx
import { Page, ServerYvee, route } from "yvee/server";

@route("/")
class HomePage extends Page {
  override body() {
    return <main><h1>Home</h1></main>;
  }
}

const app = new ServerYvee({
  id: "app-root",
  client: "/assets/client.js",
  index: "/assets/app.css",
}).register(HomePage);
const render = app.server();

Bun.serve({
  port: 3000,
  routes: { "/assets/*": { dir: "./dist/assets" } },
  async fetch(request) {
    if (request.method !== "GET") {
      return new Response("Method not allowed", { status: 405 });
    }
    const { html, status } = await render.withStatus({
      url: request.url,
      signal: request.signal,
    });
    return new Response(html, {
      status,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  },
});
```

Build and deploy the referenced files under `./dist/assets`; keep private
server files outside the directory route. If the app uses request-owned data,
verify its session in the host and pass only the intended render data to
`withStatus()`. Yvee follows guard redirects while rendering HTML; it does not
turn them into HTTP redirect responses, so the host must implement a required
HTTP redirect policy itself. The [saved route HTML](rendering.md#saving-route-html)
recipe is the static-export alternative. A static host still chooses whether
an unmatched deep link receives a generated file, the app entry, or an HTTP
404; see [browser route history](routing.md#browser-route-history).

This uses Bun's built-in [HTTP and directory routes](https://bun.sh/docs/runtime/http/routing)
and adds no Yvee runtime dependency. The repository's runnable
[Bun SSR fixture](../examples/yvee-bun/server.ts) exercises the same status and
signal boundary in the configured browser suite. Other server runtimes can
adapt the standard `Request` and `Response` boundary, but are not covered by
this recipe.

### Server runtime boundary and checked toolchains

For server imports and request rendering, use `yvee/server`. Its entry exposes
`ServerYvee` and shared page, route, guard and rendering APIs. The packed
consumer checks imported the package's root, browser, server and JSX entries as
ES modules without browser globals under Node 24.22.3 and Bun 1.4.5; the Bun
runtime check also rendered JSX through `ServerYvee.renderHTML()`. These are
the checked runtime versions, not a compatibility range. See the
T069 packed-entry report.

Framework entry import safety does not make application code automatically
safe to execute on a server. Page methods, route guards and other user callbacks
can run during server rendering. Keep browser-only work such as reading
`window`, `document`, or browser storage inside browser-only code, or guard the
access explicitly (for example, `typeof document !== "undefined"`). The
framework guards its relevant browser entry points, but shared user code must
still account for the environment in which it executes. The packed checks do
not establish that every module reachable from the compatibility root barrel
is browser-free; choose the server entry for server applications.

The maintainer build uses Bun directly. Packed bundle comparisons
were produced with Bun 1.4.5 for npm-installed and Bun-installed tarballs; the
reports do not establish results for another bundler, consumer build setup, or
runtime/toolchain version. See the [historical fixture comparison](#historical-fixture-comparison)
for the scope of the earlier measurements.

## Shared routes and guards

Both apps provide `route()`, `register()`, `error()`, `use()`, `head()`,
`listRoutes()` and `listPaths()`, with the same page and route decorators.
`listRoutes("page")` and `listRoutes("socket")` are available when an
integration needs route metadata; the platform facades do not add a socket
transport runtime.

### WebSocket session lifetime

The server hosting a session-guarded WebSocket route checks authorization when
the HTTP request is upgraded. A valid session can establish the connection;
that upgrade check alone does not continuously revalidate an already-open
socket when the session later expires or is revoked. Yvee's SocketHub owns the
client connection, not the server session or its authorization policy.

If an application needs enforcement throughout a connection, its server must
own that policy: revalidate the session at the chosen interval, on a revocation
event, or before handling messages, and authorize each sensitive operation.
When the policy determines that a session is no longer valid, server code must
stop accepting unauthorized messages and close the connection. A client-side
notification or close request is advisory and cannot enforce this policy.
On reconnect, the server must perform a fresh authorization check during the
new upgrade. Anonymous socket routes can retain their existing behavior; live
session enforcement is an opt-in application/server policy, not a change to the
default upgrade contract.

This is design guidance, not a shipped live-session enforcement feature. If a
reusable Rossa policy is desired, it needs a separate Rossa proposal and task.
That work should use a controlled server fixture to verify a valid upgrade,
session expiry or revocation, server-directed closure under the enabled policy,
and rejection of a reconnect with invalid credentials, alongside anonymous
route behavior.

Guards receive the actual app instance in `context.app`, plus `page`, `url`,
route `params`, request or browser `data`, an `AbortSignal`, and the normalized
`server` environment flag. A guard shared between browser and server apps
should rely on this common context instead of browser-only URL state. The
concrete `app` type reflects the facade where the guard runs. Existing helpers
such as `createGuard`, `requireGuard`, `allGuards`, `whenGuard` and
`paramsGuard` remain available from either platform entry. Other root helpers
such as `interpolate()` and `toURL()` remain importable from `yvee` when needed.

## Build output and measured graphs

Yvee builds the root, browser, server, dedicated worker, service worker and JSX
runtime together with Bun code splitting, then bundles the declarations with
Rollup. The two JSX subpaths share one runtime file. This package build does
not select a bundler for your app. Deploy the public entry modules, shared
chunks, CSS and referenced assets with their relative paths intact. Keep
private server output outside the public directory.

### Choose which stylesheets to load

The split CLI starter links every URL in `manifest.stylesheets` on the server
and adopts those links in the browser before hydration. That is a sample
policy for shared styles, not a requirement to load CSS for every route.
The manifest lists what was built, not what the current page needs.

For route-owned styles in the default `file` mode, link only the base styles
in the app head. Replace the starter’s blanket adoption on **both** sides:
if the browser promotes every server link to a global style, the first page’s
styles can persist after navigation. In each route, import the stylesheet
URL (for example, `import pageCss from "./page.css"`) and return
`{ link: [{ rel: "stylesheet", href: pageCss }] }` from the page’s `head()`.
Use the imported URL as-is; it already includes the mount path. In split
`bundle` mode, use the emitted stylesheet URLs rather than treating individual
CSS imports as strings. See [CLI CSS modes](../tools/yvee-cli/README.md#css-and-external-packages).

### Historical fixture comparison

T073 measured these **historical** minified ESM route fixtures with Bun 1.4.5
after installing the same package with npm and Bun. They are not current
package sizes, first-page downloads or budgets.

| Fixture | Raw bytes | Gzip bytes |
| --- | ---: | ---: |
| Root targeting browser | 76,196 | 23,624 |
| Browser entry | 68,263 | 20,813 |
| Root targeting server | 76,212 | 23,634 |
| Server entry | 37,974 | 13,305 |

In that comparison the browser entry excluded the server renderer, and the
server entry excluded the browser app, mount, navigation and client runtime
while retaining shared page loading. Both omitted SocketHub and unused
WebSocket, request, storage, streams and IndexedDB modules.

Run `bun run scripts/check-platform-bundles.ts` for the current checkout’s
packed fixtures, not to reproduce the historical numbers. To see what a
browser actually requests through first interaction, use the
[packed CLI route measurement](build-and-migration.md#measure-the-first-usable-route-from-a-packed-cli).
