# Service workers and public offline pages

The `yvee/service-worker` entry provides opt-in registration and a narrow
public offline policy. These additions are **experimental**; applications own
the worker script, its deployment, and the public files it caches. Importing the
entry does not register a worker or access Cache Storage, including during SSR.

## Register a worker

Call `registerServiceWorker` explicitly in browser application code, for example
after mounting. Startup and hydration do not need to wait for registration.

```ts
import { registerServiceWorker } from "yvee/service-worker";

const registration = await registerServiceWorker("/catalog/sw.js", {
  scope: "/catalog/",
  type: "module",
});
```

The promise resolves to the native `ServiceWorkerRegistration`, or `undefined`
when the service-worker API is unavailable or the context is not a secure
browser context. Registration errors propagate. The script and explicit scope
must resolve to the current origin; the scope must end in `/` and have no query
or fragment. The browser enforces its own scope restrictions. Use a trusted,
application-configured script URL, not user input. The returned native object
supports operations such as `update()` and `unregister()`.

Browsers may not immediately control an already open page. A later visit or
reload may be needed. Route changes and app unmount do not unregister the
worker. Yvee does not automatically call `skipWaiting()` or `clients.claim()`.

## Configure the worker

Build the application's worker entry as a module and serve it at the registered
URL. Call `serveOffline` inside that service worker:

```ts
import { serveOffline } from "yvee/service-worker";

serveOffline({
  cacheId: "catalog",
  version: "release-42",
  assets: ["/catalog/assets/app.abc123.js", "/catalog/assets/style.abc123.css"],
  fallback: "/catalog/offline.html",
  navigations: ["/catalog/", "/catalog/help"],
});
```

`cacheId` and `version` are nonempty strings. Keep the ID stable and use a new
version for each published configuration or resource revision. A completed
version is immutable: reinstalling it with a different configuration fails.
Paths must be exact origin-rooted paths within the registered scope. Queries,
fragments, backslashes, escaped separators or dots, cross-origin paths, and
duplicates within either list are rejected. The fallback must be a static,
public HTML document; it may reference assets included in `assets`.

During installation, Yvee fetches the fallback and assets without credentials
and forbids redirects. Each response must have status 200 and an explicit
`Cache-Control: public` directive, with neither `private` nor `no-store`.
Responses varying on `*`, cookies, authorization, or proxy authorization are
rejected; the fallback also requires a `text/html` content type. A failed
installation leaves the previous active worker available. Once a verified
version activates, it removes older caches owned by the same scope and cache
ID, leaving other applications' caches alone.

For eligible GET requests, listed assets are served from the precache unless the
request's credentials mode is `include`. A cache miss goes to the network.
Same-origin requests can carry cookies, so configure only public assets.

A plain `<link rel="stylesheet">` can send an `include` request, which bypasses
the precache even when its URL appears in `assets`. For a public same-origin
stylesheet used by the offline document, set `crossorigin="anonymous"`.

```html
<link rel="stylesheet" href="/catalog/assets/style.abc123.css" crossorigin="anonymous">
```

This uses CORS mode with `same-origin` credentials, making the listed
stylesheet eligible for the precache. Same-origin credentials can still be sent
on a network fetch. A cross-origin stylesheet would require a CORS response and
would be outside this same-origin precache. [HTML Standard](https://html.spec.whatwg.org/multipage/urls-and-fetching.html#cors-settings-attributes)

Listed navigations use the network first and receive the fallback only on a network
failure. HTTP errors and redirects remain network responses, and aborted
navigations propagate their abort. Requests with authorization or range headers,
query strings, other origins or outside the scope, and non-GET requests are not
handled by this policy. Other requests use normal browser fetching. No runtime
responses, SSR route HTML, or application data are added to the cache.

## Deploy and verify

Serve the module script at a stable URL with a JavaScript media type, under the
intended scope. Configure the host to serve the worker, fallback, and each asset
as real files, with the response headers above; a route fallback that returns app
HTML in place of these files will fail installation. For a nested deployment,
keep all configured paths inside that scope and ensure bundled asset paths match
the files actually published. Worker updates follow the browser lifecycle, so
existing tabs can remain on the old version until it is safe to activate the new
one.

Verify an installed production build online and offline, including a controlled
page, public asset requests, eligible navigation, and a failed update. Check
that private or authenticated data stays outside the configured public paths.
The application is responsible for offline writes, push, background sync, and
any policy beyond this helper; these are not supplied by Yvee. Browser and
hosting behavior outside the project's tested environments is not established.

## Dedicated workers for computation

The experimental `yvee/worker` entry is separate from service workers. It
provides typed request and reply calls to an application-owned dedicated worker;
it does not cache files or register a service worker. Importing the entry and
creating a client are safe during SSR and do not start a worker. Hydration also
does not start one automatically: the first explicit `call` in a browser invokes
the factory. Calls outside a browser reject.

Create a worker entry such as `docs-worker-handler.ts`:

```ts
import { serveWorker } from "yvee/worker";

export const operations = {
  countWords(text: string) {
    return text.trim() ? text.trim().split(/\s+/).length : 0;
  },
};

serveWorker(operations);
```

Create and use its client from browser application code:

```ts
import { workerClient } from "yvee/worker";
import type { operations } from "./docs-worker-handler";

const client = workerClient<typeof operations>(
  () => new Worker(new URL("./docs-worker-handler.ts", import.meta.url), { type: "module" }),
);
const count = await client.call("countWords", "one two", { timeoutMs: 5000 });
client.dispose();
```

The handler import must be type-only: importing it at runtime on the main thread
would execute `serveWorker` outside a dedicated worker. Bundle the worker entry
using a tool that supports this `new URL(..., import.meta.url)` pattern and
publish the emitted worker and its dependencies at their generated URLs. Ensure
those URLs work under the deployed base path; the exact build and hosting setup
is application-owned.

A client owns one lazily created worker. Reuse it for related calls and dispose
it when its owning component or application no longer needs it. Disposal
terminates the worker, rejects outstanding calls, and makes the client unusable.
A transport error also terminates the client. Inputs and results must be
structured-cloneable; `transfer` can transfer ownership of supported input
objects. A call can accept an `AbortSignal` or a finite nonnegative `timeoutMs`.
Abort and timeout reject that call locally and ignore a later reply; they do not
interrupt an operation already running in the worker. Dispose the client to
terminate the whole worker, including other pending work.
