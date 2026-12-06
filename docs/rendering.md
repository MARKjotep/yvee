# Rendering

Yvee renders HTML and SVG with TSX. The same trees can be rendered into the
browser DOM, serialized on the server, and reused for hydration. This guide
covers TSX, the DOM renderer, browser element helpers, document head, server
rendering, trust boundaries and CSP.

Related guides: [State](state.md) for reactive bindings, [Routing](routing.md)
for pages and transitions, and [Scopes](scopes.md) for request-owned SSR
services.

## TSX and the DOM renderer

Write markup in `.tsx` files with the HTML and SVG intrinsic elements exposed
by Yvee's JSX types. SVG markup keeps SVG namespace semantics, including the
HTML integration point inside `foreignObject`; HTML descendants there use the
HTML namespace, and an SVG subtree nested inside it returns to the SVG
namespace. The intrinsic element map covers HTML and SVG; MathML elements such
as `math` are not part of that public TSX surface.

SVG JSX attributes use native names, such as `font-size`, `fill-rule`, and
`viewBox`. CSS style objects use camelCase keys, such as `style={{ fontSize: "12px" }}`.

Yvee uses the automatic JSX
runtime, so no import is needed for JSX. Configure TypeScript (and Bun 1.4+)
with:

```json
{
  "compilerOptions": {
    "jsx": "react-jsx",
    "jsxImportSource": "yvee"
  }
}
```

TypeScript and Bun resolve `yvee/jsx-runtime` (`jsx`, `jsxs`, `Fragment`) or
`yvee/jsx-dev-runtime` (`jsxDEV`, `Fragment`) from that setting. A `key` stays
in the attribute object, matching classic behavior.

```tsx
import { State } from "yvee";

const count = State(0);

const view = (
  <>
    <h1>Counter</h1>
    <button on={{ click() { count.value++; } }}>Clicks: {count}</button>
  </>
);
```

JSX `on` handlers are registered as direct native listeners when the rendered
node is staged. The event map stays fixed for that node's lifetime; replacement
rendering cleans up the old node's listeners. JSX does not provide delegated
events or capture, passive, or once options. Use the element's native
`addEventListener` and `removeEventListener` APIs for these options.

State values can appear in children and supported attributes. The renderer
registers bindings so updates change the corresponding browser content. App
mounting handles rendering and activating those bindings for page content.

`DOM` is the node class; `DOMNode` is its type alias. Internally `dom` creates
nodes and `frag` groups children; automatic-runtime TSX reaches them through
`yvee/jsx-runtime`. `DOMAttr`/`DOMValue` describe attributes, and
`DOMRenderable`/`DOMContext` describe accepted children, including promises.
`DOMComponent<Props>` is a typed function component. Because TSX elements may be
promises, the renderer awaits async components during SSR and navigation.

TSX children follow the `DOMContext` grammar: strings, numbers, booleans,
`null`/`undefined`, promises, recursively nested arrays, state values,
zero-argument functions, Yvee `DOM` nodes, and objects. Arrays render in order;
functions are called and their returned values are rendered. Sets render their
values joined by spaces. Other objects are serialized with `JSON.stringify`
(through Yvee's `ngify` helper). Yvee `DOM` nodes take the nested-rendering
path. Native browser `Node` objects have no dedicated insertion path and are
handled as ordinary objects by that serializer; JSX does not insert them into
the document as live nodes. `symbol` and `bigint` are outside the declared
child type.

### Experimental component error boundary

`ErrorBoundary` is experimental. It takes a required lazy `render` callback and
a `fallback(error, reset)` callback. The boundary wraps its content in a `div`
marked `data-yv-error-boundary`; that attribute is reserved and cannot be
overridden. Optional wrapper attributes use the normal component attribute
contract.

The initial render waits for the callback and promise-valued contexts reachable
through its returned DOM tree, following promises, arrays, and DOM children.
Rejections show the fallback. Nested boundaries handle their own errors first.
The supplied `reset()` reruns `render`; on success it replaces the fallback,
and on another failure it refreshes the fallback with the new error. Keep
construction inside `render` so retry can recreate the subtree.

The boundary covers async construction and promise resolution in that returned
tree. It does not invoke function-valued contexts to inspect their results, and
it does not catch event handlers, state subscriber failures, or work started
after the render callback returns. Route error pages and SSR response status
handling remain independent.

```tsx
import { ErrorBoundary } from "yvee";

function Profile() {
  return <p>Profile</p>;
}

function ProfilePanel() {
  return (
    <ErrorBoundary
      render={() => <Profile />}
      fallback={(error, reset) => (
        <section role="alert">
          <p>Could not load profile: {String(error)}</p>
          <button on={{ click: () => { void reset(); } }}>Retry</button>
        </section>
      )}
    />
  );
}
```

Classic JSX factories remain supported for existing code. Set
`"jsx": "react"`, `"jsxFactory": "dom"`, `"jsxFragmentFactory": "frag"`, then
import the factories with `import { dom, frag } from "yvee"` where JSX is used.
Automatic JSX resolves types from `yvee/jsx-runtime`; classic JSX resolves them
from the imported `dom` factory. Yvee declares no global `JSX` namespace, so
these types can coexist with other JSX runtimes in one TypeScript project.
Intrinsic refs use the native element type for standard HTML and SVG tags. For
tag names defined by both namespaces, such as `a`, TypeScript permits either
corresponding ref because JSX typing cannot infer the namespace from an
ancestor element.

The coexistence claim is bounded by the fixtures: Yvee automatic JSX,
factory-scoped classic JSX, and one deliberately incompatible alternate
automatic runtime compile together without React declarations or a global Yvee
`JSX`. This does not promise compatibility with every third-party ambient JSX
declaration combination; test the declarations used by your project.

Consumers can add a typed custom intrinsic tag by augmenting
`JSX.IntrinsicElements` in `yvee/jsx-runtime` for automatic JSX, or
`dom.JSX.IntrinsicElements` in `yvee` for classic JSX. Declare each custom tag's
props there; unregistered names remain errors. Built-in HTML and SVG
attributes, CSS properties, and the data/ARIA attribute property types use
Yvee's declared contracts.

TypeScript accepts arbitrary values for hyphenated JSX attributes such as
`data-count` and `aria-label`, even when their declared property types are
narrower. TypeScript checks those same property types in a typed attribute
object or spread. Use typed attribute objects when the value needs static
checking; validate direct hyphenated JSX values at runtime when they cross a
trust boundary.

### Static TypeScript checks and runtime behavior

TypeScript checks typed TSX against Yvee's declared intrinsic and component
props. For example, `<Card title={42} />` is a compile-time error when `Card`
declares `title: string`. JavaScript and TypeScript `any` can bypass that check;
Yvee does not inspect a component's prop schema at runtime, so a component may
receive the wrong value.

Some runtime constraints are checked independently of TypeScript. For example,
`new DOM("bad tag", {}, [])` throws `TypeError` because the tag name is invalid,
and the renderer rejects unsafe URL attributes and unsafe inline script/style
content. These focused checks are not general data validation: validate
untrusted request, storage, or component data at the boundary where it enters
the application.

Optional attributes — intrinsic attribute maps and `DOMAttr` alike — are typed
as `?: T | undefined`. Forwarding a conditionally-present value such as
`disabled={props.disabled}`, `aria-label={props.ariaLabel}` or `on={props.on}`
type-checks under `exactOptionalPropertyTypes`; the renderer omits every
`undefined` attribute, so defined-and-truthy, absent and explicitly-`undefined`
attributes produce the same markup for the same value.

### Class and style attributes

`class` accepts a string or an array of strings; arrays are joined with spaces.
`style` accepts a CSS string or an object. Object property names use camelCase
for standard CSS properties and are serialized as kebab-case; custom properties
keep their `--name` spelling. Stateful object properties update in the browser,
and setting a property to an empty or nullish value removes it. Numeric object
values are serialized as written: Yvee does not append `px`, so dimensional
values need an explicit unit string (for example, `width: "12px"`).

### Components and children

A component is a function the renderer calls with attributes as its first
argument and JSX children as **rest arguments**:

```tsx
import type { DOMContext } from "yvee";

function Card(props: { title: string }, ...children: DOMContext[]) {
  return (
    <section>
      <h2>{props.title}</h2>
      {children}
    </section>
  );
}

const card = (
  <Card title="Hello">
    <p>Body</p>
  </Card>
);
```

`DOMComponentProps` and `DOMComponent<Props>` describe that shape. Children are
never placed on the props object, so `props.children` is always `undefined` and
rendering it silently drops the content; render the `...children` rest parameter
instead. Prefer typing the props parameter with your own props object: the
permissive `DOMAttr` index signature that `DOMComponentProps` carries types
unknown keys — including `children` — as `any`, which hides the mistake from the
compiler.

`renderDom(value, idm?)` converts a DOM tree into markup plus deferred browser
binding instructions and returns `RenderedDOM` (`ctx`, `oz`, `id`). Ordinary
applications should use `Yvee.render` rather than calling the renderer directly.

An element's `ref` is assigned when the mounted tree's OZ bindings are staged,
after its DOM node exists. Resetting that owner clears the ref only while it
still points to the element that owner assigned, so cleanup from an older mount
cannot clear a replacement mount's value. Removing a referenced node directly
with DOM APIs does not clear the ref immediately; the next OZ staging sweep
detects the disconnected node and runs its owner cleanup. Use the renderer's
normal replacement or disposal path when the ref should be released promptly.

## Direct browser element access

Use an element ref or the native DOM API for direct access to a browser node.
Page markup and reactive bindings are provided by the DOM renderer.

```ts
const panel = document.querySelector("#details");
panel?.classList.add("is-open");
panel?.setAttribute("aria-expanded", "true");
```

The jQuery-style selector and wrapper are available in the companion
[`@yvee/qt` package](../packages/qt/README.md). Yvee's root still exposes
`getElementById`, `Toggled(condition, value, otherwise?)`, and the
compatibility type alias `renderedDom`.

## Server rendering

Configure the same routes on the server and render a URL to an HTML document:

```ts
import { Yvee } from "yvee";
import { app } from "./app";

const renderPage = app.server({ id: "app-root" });
const html = await renderPage({ url: "/users/42" });
```

`renderPage.withStatus(request)` returns `{ html, status, reason? }`. A server
request accepts `url`, `data`, `error`, `nonce` and `signal`. Data is passed to
the page and its `fetch` method; `error` selects a registered error page.

A guard `stop` does not reject the render. The registered 403 error page (or the
built-in failure page) renders inside the app shell with
`<body data-error="403">`, and the result is
`{ status: 403, html, reason: "guard-stop" }`. The `reason` field is absent from
every other result. Guard redirects are followed internally before rendering;
`allow`, `void` and other continuing decisions render the requested page
normally. Global guards are skipped while the 403 page renders so the same
rejection cannot suppress it.

The `<body data-error="...">` marker is part of the hydration contract: it is
read as an error-page hint during the initial load, then preserved for error
pages and removed for success pages. After hydration, `document.body.dataset.error`
matches the committed page's error status, or is absent for a `2xx`/`3xx` page.

Request URLs are normalized to root-relative paths before page selection. `""`
and `"?"` render the home page, a bare `"about"` is treated as `/about`, and query
strings or fragments do not affect which page loads. When no page matches, the
reported missing path drops the query string and trailing slashes and
percent-encodes markup-like characters; traversal-like inputs such as encoded
dots or `%00`, and very long paths, render `404` instead of throwing. This is
documented behavior, not validated input.

`app.render()` also returns a callable server renderer, so a default export can
serve both environments:

```ts
export default app.render({ id: "app-root" });
```

In a browser the same value behaves as a mount promise. In a server it can be
called with a `ServerRequest`.

The render result also exposes `.app`, the `Yvee` instance that produced it. An
entry can import its configured app under a distinct local name and re-export the
instance from the built renderer, so downstream tooling can inspect routes
without importing the application module:

```ts
import { app as application } from "./app";

const renderer = application.render();
export default renderer;
export const app = renderer.app;
```

`renderer.app.listPaths()` and `renderer.app.listRoutes()` return the same
registrations the server renders. The default export stays the callable
renderer, and the named `app` export is the instance associated with it.

The browser renderer evaluates the page and component code in the browser, then
reuses matching server-rendered DOM nodes and attaches the client bindings. It
does not resume the server's JavaScript objects, closures or resource scopes.
This is DOM adoption with client setup, not a serialized JavaScript heap
continuation. If the first client markup differs, the mount contents are
replaced; pass `hydrate: false` to `app.render` to always replace them.

### Consume-once SSR data

`page.ssrData<T>()` exposes the data seeded for the current document at most
once, so a view can tell fresh SSR data from re-seeded data:

The optional `T` is a caller-selected type assertion. It is not checked against
the server payload at runtime; keep it aligned with the app's data contract.

- During server rendering (no `document`) it returns `page.data` on every call,
  so repeated renders stay deterministic.
- In the browser the first call after `app.render()` returns the hydrated
  payload; later calls, re-renders and client-side navigations return
  `undefined`. The window opens when the initial mount starts and closes when it
  settles, so a page reached by navigation never sees another page's payload.
- `page.data` is not modified. Read it for ordinary values and use `ssrData()`
  only for hydration-specific work.

```tsx
override body() {
  const seeded = this.ssrData<{ user: string }>();
  return <p>{seeded ? `Hello ${seeded.user}` : "Local view"}</p>;
}
```

The window is per document, not per page instance: a second call in the same
pass already returns `undefined`, matching the module-level `reconciled` flag it
replaces.

An application can use this in its page `fetch` method to avoid repeating the
request during the initial client hydration: in the browser, read and validate
`ssrData()` first, then skip the request when the seed is valid. On the server,
run the request as usual; client-side navigation has no hydration seed and also
runs the request. `ssrData<T>()` itself is only a type assertion, and this
application pattern does not provide a general request cache or deduplication
guarantee. The focused [SSR data tests](../test/yvee/ssr-data.test.ts) cover the
consume-once payload and the app-level fetch-skip pattern.

`ServerOptions` supports `id`, `class`, `data`, a per-request `dataFactory`,
and an optional `maxOutputBytes` limit, for example
`app.server({ maxOutputBytes: 1_000_000 })`.

The positive safe integer limit is inclusive and counts uncompressed UTF-8
bytes in the complete document: doctype, wrappers, body, configured and TSX
head, attributes, hydration markers, nonce and selected bootstrap JSON. Each
render invocation gets an independent budget. A render that exceeds it rejects
with `ServerOutputLimitError` and returns no partial HTML; `withStatus()` uses
the same rule. The renderer checks the request signal at work boundaries and
before returning, but cancellation remains cooperative while application code
or work that ignores the signal is running.

Bootstrap JSON uses native `JSON.stringify`, whose intermediate string and the
source data are outside this serialized-output bound. The limit covers the
escaped bootstrap markup retained in the document. It is not a process memory
limit; descriptors, binding metadata, user-created values and engine scratch
space are also outside its scope.

`ServerRenderer<T>` is the callable renderer with `withStatus()`.
The inert `#ssr` JSON script keeps the supplied payload shape and carries a
`data-yvee-owner` marker matching the rendered root ID. The browser reads it
only for that owner; older documents without the marker remain readable by
their body root. Treat every serialized value as public browser data, including
values returned from `dataFactory` or used as its fallback.

Hydration adopts matching server nodes. If the first client render does not
match, Yvee replaces the mounted root with the client output. User edits made
before readiness to nodes that are absent from that output are discarded; put
interactive controls in the client-rendered tree when their pre-ready values
must survive.

In Chromium, Firefox and WebKit, a Playwright test blocks the client bundle,
edits a matching SSR text input and checkbox, then releases hydration. The live
input value, unchecked checkbox state, focus, selection range and original
control nodes survive adoption. Post-ready input and checkbox edits still work;
a reactive value update changes the input's `value` attribute without replacing
the pre-ready live value. A separate mismatch test confirms that replacement
discards edits on nodes absent from the client output. These tests automate
browser-facing edits; they do not exercise operating-system or browser-profile
autofill, or establish behavior for other control interactions. See the
[pre-hydration control test](../browser/hydration-inputs.spec.ts), the
[keyed input adoption test](../browser/keyed.spec.ts), and the
[mismatch replacement test](../browser/ssr-handoff.spec.ts).

### Deterministic first render

Hydration compares the server markup with the browser's first render. To reuse
the server nodes, callers need to render the same initial tree with the same
root ID seed and the same data. Keep the order and conditions that create nodes
stable too: a conditional branch that differs, or a different number/order of
rendered nodes, can shift generated IDs and make the markup differ. Use the
same app/root ID in the server document and browser mount. If the initial
content depends on a value that is available only in the browser, defer that
content until after the initial mount instead of letting it choose a different
SSR branch.

Derive initial conditional markup from the same owner-scoped bootstrap data on
both sides. The `#ssr` payload is associated with its root and is consumed by
that owner; a secondary root cannot consume the primary root's payload. Any
serialized bootstrap value is visible to the browser, so include only values
intended for the client. Owner scoping prevents cross-root consumption; it does
not make the payload private.

Locale and time zone are inputs too. Avoid server or browser machine defaults
when localized output must agree on the first render. Include explicit
`locale` and `timeZone` values in the request data used to produce the SSR
markup and the matching initial browser view, and pass them to
`new Intl.DateTimeFormat(data.locale, { dateStyle: "medium", timeZone: data.timeZone }).format(date)`.

This makes those formatting choices explicit; it does not promise identical
output across different runtime locale-data versions. If the exact formatted
text must be identical, provide that text as shared initial data. Alternatively,
render environment-dependent content only after mount.

These responsibilities follow the renderer's seeded ID sequence and the
existing SSR checks: [seeded SSR ID isolation](../test/yvee/ssr-isolation.test.tsx),
[request-local locale and time-zone data under reversed completion](../test/yvee/ssr-locale-context.test.tsx),
and [browser SSR handoff behavior](../browser/ssr-handoff.spec.ts).

### Saving route HTML

`app.listPaths()` returns registered page paths, including the app's base. It
excludes socket routes and uses parameter names as sample values:
`/users/:id` becomes `/users/id`. Duplicate sample paths appear once. Use real
parameter values when your pages fetch records by ID.

`app.renderHTML(url, options?)` returns a promise for a complete HTML document.
Its optional settings are `data`, `signal`, `error` and `nonce`, just like a
server render request. It runs the normal page loading, guards and layout.

```ts
for (const path of app.listPaths()) {
  const html = await app.renderHTML(path, { data: {} });
  const filename = `./output${path === "/" ? "" : path}/index.html`;
  await Bun.write(filename, html);
}

// Supply a real ID for a specific page:
const html = await app.renderHTML("/users/42");
await Bun.write("./output/users/42/index.html", html);
```

These files contain the rendered HTML; referenced scripts, styles and images
still need to be served when testing in a browser.

## Document head

`HeadConfig` describes document metadata and resources:

```ts
type HeadConfig = {
  lang?: string;
  base?: Record<string, string | boolean>[];
  title?: string;
  style?: string;
  description?: string;
  meta?: Record<string, string | boolean>[];
  link?: Record<string, string | boolean>[];
  script?: (Record<string, string | boolean> & { body?: string })[];
  css?: string | string[];
  js?: string | string[];
  elements?: DOM[];
};
```

A page returns any `HeadResult`: a `HeadConfig`, a DOM node, a trusted style
string, or nothing. `HeadDefaults` accumulates app-level defaults; `app.head()`
adds values inherited by page head values. `applyHead(config, owner, options)`
mounts owned head nodes in a browser and returns a cleanup with stylesheet
readiness, deferred activation and cancellation.

Set an app-wide document language with `app.head({ lang })`. A page can
override it with its `lang` property while continuing to provide JSX metadata
from `head()`:

```tsx
import { Page, route } from "yvee";
import { app } from "./app";

app.head({ lang: "en" });

@route("/es")
class SpanishPage extends Page {
  override lang = "es";

  override head() {
    return <title>Bienvenido</title>;
  }
}
```

Pages with no language override inherit the app value. SSR defaults to English
when no app language is configured; an unconfigured browser mount retains the
host document's language.

When multiple mounted owners specify a `base`, the most recently activated
owner's base is placed first because browsers resolve URLs against the first
`<base>` element. Disposing that owner removes only its own base and restores
the previous owner's base as the effective one.

Relative asset values from Bun's file loader are resolved automatically. A head
`link` `href`, `css`, `js` or `script` `src` starting with `./` or `../` is
resolved against the last `base` href (default `/`) when the head is emitted, so
SSR and the client apply the same URL:

```ts
import favicon from "./static/favicon.svg";

app.head({
  link: [{ rel: "icon", type: "image/svg+xml", href: favicon }],
});
// base "/"       -> href="/static/favicon.svg"
// base "/notes/" -> href="/notes/static/favicon.svg"
```

Absolute `/…`, `data:`, `http(s):`, protocol-relative `//`, anchor and empty
values are emitted unchanged.

Plain `HeadConfig` fields such as `title` and `description` are static values.
For reactive metadata, return DOM elements containing state from `Page.head` or
from an optional `head({ page })` export in a lazy page module:

```tsx
// page.tsx
import { Page, State, route } from "yvee";

@route("/status")
export class StatusPage extends Page {
  title = State("Initial title");
  override body() {
    return import("./status-view");
  }
}

// status-view.tsx
import type { StatusPage } from "./page";

export const head = ({ page }: { page: StatusPage }) => (
  <title>{page.title}</title>
);

export default function View({ page }: { page: StatusPage }) {
  return (
    <main>
      <h1>Status</h1>
      <button on={{ click: () => { page.title.value = "Updated"; } }}>
        Update title
      </button>
    </main>
  );
}
```

`Page.head()` and `app.head()` accept the same head result. Use DOM nodes for
shared markup and reactive head attributes; record-based metadata remains
supported.

## Rendering trust and CSP

Ordinary body text and attribute values are escaped during SSR and set through
DOM APIs during browser updates. Tag names, attribute definitions, CSS, scripts
and component functions are application-authored code. Yvee does not sanitize
arbitrary HTML or untrusted CSS/JavaScript.

DOM rendering, reactive attributes, configured head attributes and
`$.attr.set(...)` share these rules:

- Invalid attribute names are not emitted. String event attributes (`onclick`,
  `onload`, etc.) and `srcdoc` are rejected. Register functions with
  `on={{ ... }}`.
- URL attributes accept relative URLs and HTTP(S). `href`/`xlink:href` also
  accept `mailto:` and `tel:`; `data:` links are rejected, including raster
  images and SVG data. `src` accepts base64 PNG, GIF, JPEG, WebP and AVIF
  images. Other explicit schemes, SVG data URLs and non-image `data:` URLs in
  `src`, and any data URL in `srcset`, are rejected. `srcset` accepts
  comma-separated URL/descriptor candidates. These checks do not restrict
  HTTP(S) destinations; use application policy and CSP for that. If an
  application intentionally supported `data:` links before this change,
  replace them with an ordinary URL or an application-owned download flow.
- Inline script/style children must be static trusted text. Configured head code
  and TSX code reject HTML closing-tag sequences that could terminate their
  container. Script HTML-comment/open-script sequences are also rejected. Code
  is emitted as code, so JavaScript operators such as `<` and `&&` retain
  meaning.

For untrusted rich text, have an application-owned sanitizer return a
`DocumentFragment` and append it directly to an application-owned host. This
reference policy permits a small set of formatting elements and no attributes:

```ts
import DOMPurify from "dompurify";

const formattingTags = ["p", "strong", "em", "ul", "ol", "li", "blockquote", "br", "code"];

function appendRichText(host: HTMLDivElement, source: string) {
  const fragment = DOMPurify.sanitize(source, {
    ALLOWED_TAGS: formattingTags,
    ALLOWED_ATTR: [],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    RETURN_DOM_FRAGMENT: true,
  });
  host.append(fragment);
}
```

Use this inside a dedicated host whose children the application owns. Keep
Yvee ownership markers and colliding IDs out of sanitizer output. A framework
render that replaces the host or its contents follows normal ownership
behavior; Yvee does not attach bindings to the inserted fragment. Use a fresh
fragment for each insertion. Sanitizer configuration and updates remain the
application's responsibility.

Yvee 1.0 does not support enforcing Trusted Types across its framework sinks.
With `require-trusted-types-for 'script'`, Chromium can reject framework
string-parser inputs used by mount and hydration, document-head updates,
and keyed rendering. A rejection can stop mount
before the app becomes ready. Yvee creates no Trusted Types policy, including
no default policy; an application policy that blesses framework strings would
weaken this boundary and is not a supported workaround.

Direct fragment insertion avoids a second parse. The
[Chromium enforcement fixture](../browser/trusted-types.spec.ts)
demonstrates the current mount failure. Keep the existing CSP nonce checks
separate: a nonce authorizes selected scripts or styles, but does not satisfy
Trusted Types enforcement. Treat the directive as unsupported with Yvee 1.0
and test the complete application before enabling it.

For JSON handoff, use `renderJSONScript(payload, { id, nonce })` or
`serializePayload(payload)` inside a trusted JSON script container. These
helpers escape `<`, `>`, `&` and Unicode separators while preserving parsed
data. They reject cycles, BigInt, undefined, functions, symbols and nonfinite
numbers as JSON values. Native JSON behavior still applies to `toJSON` methods
and omitted symbol keys. Never put user data directly in executable script
bodies.

```ts
import { renderJSONScript } from "yvee";

const nonce = crypto.randomUUID(); // Generate for each response.
const html = await renderPage({
  url: request.url,
  data,
  nonce,
  signal: request.signal,
});
const responseHTML = html.replace(
  "</head>",
  `${renderJSONScript(data, { id: "payload", nonce })}</head>`,
);
// Set the matching Content-Security-Policy response header in your server.
```

The server request's `nonce` overrides configured nonces on framework-created
scripts/styles, including TSX head/body elements. Pass that same response nonce
to `app.render({ nonce })` so client-created head nodes and subsequent rendered
content can use it. An authorized bootstrap script can read its `.nonce`
property and pass it to the mount. Do not store a request nonce in shared app
defaults. The server integration sets the CSP header and nonces on its own entry
scripts. A nonce does not authorize style attributes; move such CSS into allowed
styles. Scripts produced through an HTML template are inert under normal browser
rules; use configured `head.script`/`head.js` for browser-executed head scripts.

Validation failures reject SSR or initial mounting. Navigation head failures
clean up staged head nodes and report through `app.onError`. A rejected reactive
attribute update leaves the DOM attribute unchanged; it is reported through the
state error channel and rejects the next `flush()`.

The lower-level `validateAttribute` and `inlineContent` helpers implement these
rules in `src/dom/render/trust.dom.ts`. Only `serializePayload` and
`renderJSONScript` are exported from the package root; treat the rest as
internal.

## SSR request ownership

`renderPage({ url, data })` snapshots arrays and plain objects, including nested
containers, and freezes the copies. Caller objects remain untouched. Page data's
top level is local and can receive fetched fields; nested input data is
read-only. Service/class instances and accessors are rejected in this plain-data
path. This also applies to default data passed to `server({ data })` or inherited
from the app. Keep shared configuration free of user-specific mutable values.

Use a factory for mutable data or services with a request lifetime:

```ts
import { Scope } from "yvee";

const renderPage = app.server({
  async dataFactory({ data, signal, onDispose }) {
    const service = await openRequestService(signal);
    onDispose(() => service.close());
    const scopes = Scope.create({ request: { service } });
    return { ...data, scopes }; // Return fresh containers for this request.
  },
});

await renderPage({ url: request.url, data: requestData, signal: request.signal });
```

`dataFactory` takes precedence over plain-data defaults and receives the
original request data. It owns copying, validating and combining that data.
Register each resource immediately after acquiring it; cleanup runs after the
entire document has rendered, on failure, or after aborted work unwinds.
Cancellation is cooperative: async work must honor the supplied signal. Cleanup
is awaited in reverse order, and all registered cleanups are attempted.
Combined render/cleanup failures are reported in an `AggregateError` with the
render error first.

The renderer checks the signal at request-work boundaries, but it cannot
synchronously interrupt JavaScript or arbitrary rendering work that does not
observe the signal. A failed or aborted render rejects; it does not return
success HTML. `ServerRenderer` returns a completed HTML string and has no
renderer-owned render deadline, output-size limit, streaming response, or
synchronous cancellation guarantee. A host can enforce request deadlines or
HTTP response-size policies, but checking the completed string's byte length
does not limit memory used while producing it. See the
[SSR failure, abort and cleanup tests](../test/yvee/ssr-isolation.test.tsx).

`Scope.create` returns an independent `use(name)` container. It retains service
references and seals a top-level copy, like global registration. Create it per
request and pass it explicitly; it is not resolved by global `Scope.use` or
`Field` decorators. Global Scope/Field remain application-wide. They must not
contain per-user state and must never be cleared between concurrent requests.

Guards use `context.data`, `context.url` and `context.signal` for request values.
`context.app` remains the shared app; do not mutate its data, URL/loading state,
head defaults or route registration while serving requests. Lazy modules are
cached, so create mutable state in page instances or exported factories,
including `head({ page })`. A fresh controller cannot isolate a module-level
singleton. SSR collects binding descriptions locally and never stages them in
the browser `Wizard`. Use the same app root seed, data and tree for deterministic
hydration.

For multiple browser apps, give every mount a distinct root ID. Links belong to
the nearest mounted app. Only the primary app should own browser history; mount
secondary apps with `history: false`. Document title remains shared: the latest
committed title wins, and disposal restores a prior title only if it still owns
the current value.

## Keyed lists

Use `keyed` when a list needs to retain the same row element and its local state
when items move. It is an explicit opt-in; JSX `key` remains an ordinary
attribute or component prop. The list element owns all of its direct children,
so keep static siblings outside it and use valid HTML parents such as `tbody`
for table rows.

```tsx
import { State, keyed } from "yvee";

const todos = State([
  { id: "write", title: "Write" },
  { id: "review", title: "Review" },
]);

const list = (
  <ul>
    {keyed(todos, {
      key: todo => todo.id,
      render: ({ item, index }) => (
        <li>{item.value.title} (position {index})</li>
      ),
    })}
  </ul>
);
```

Keys must be unique strings or finite numbers. Keys identify a row only within
its current list parent. A retained key keeps its row node, local state,
subscriptions, refs and handlers; its `item` and `index` inputs update
reactively. A direct read such as `item.value.title` in the factory captures
the value used when that row was created. Create a derived value from `item` and render that state when a property must
follow item updates. Inserting a new key
creates a row. Removing it runs owned cleanup once; inserting it again creates
a new lifetime with reset local state. Moving a row to another list parent also
starts a new lifetime.

The source must be a Yvee `Stateful` instance (`State` or an awaited `Derived`)
whose value is an array. Publish changes by assigning a new array. A plain
object that only looks like a state source is rejected. Duplicate or invalid
keys reject the update before changing the last valid DOM. Strings are safe to
use as keys, including empty strings and unusual Unicode, but key values are
encoded into server-rendered markers and therefore visible to clients; do not
put secrets in them. Ordinary non-keyed lists continue to replace their
children according to the existing renderer behavior.

Key identity is scoped to one keyed list parent. Equal keys in sibling or
nested lists do not share rows, and moving an item to a different list parent
creates a new row lifetime. The [nested and sibling list browser test](../browser/keyed.spec.ts)
checks that their retained nodes and ownership stay separate.

Initial SSR and client rendering await each row factory. Consequently a
never-resolving factory can delay the initial mount. After the list has mounted,
a newer source update supersedes pending work from an older generation, so a
stalled factory for a removed row does not hold the newer commit or `flush()`.
If a keyed list is replaced by ordinary list rendering, parent markup changes,
or hydration cannot match the server rows, affected row state resets.

To migrate, first identify a list whose existing rows need to survive reorder.
Use a stable application ID for `key`, keep durable data above the list, and
move per-row UI state into the row factory. To roll back, restore the previous
array expression or per-row state arrangement. The next mount recreates rows
and their local UI state, so data that must survive belongs outside the list.

## Related

- [API reference: server rendering and document head](api-reference.md#server-rendering-and-document-head)
- [API reference: DOM, TSX and browser element helpers](api-reference.md#dom-tsx-and-browser-element-helpers)
- [Routing](routing.md)
- [State](state.md)
- [The Bun demo](../examples/yvee-bun/README.md)

### Layout resource ownership

A layout receives a resource scope as its second argument. Register subscriptions
and other layout-owned resources with it so the same layout works on the server
and in the browser:

```text
app.Main(async (content, { resources }) => {
  const unsubscribe = await StateHook(() => {
    // React to a change in sharedState.
  }, [sharedState]);
  resources.defer(unsubscribe);
  return content;
});
```

On the server, each request has its own scope, disposed after rendering even
when rendering fails. In the browser, the scope belongs to one mount and stays
alive across soft route and region changes; it is disposed on unmount or a
failed or superseded mount. The scope signal indicates disposal, not request
cancellation. Server rendering waits for an asynchronous layout to settle before
cleaning up, so a layout that never settles also delays request cleanup. Late
registrations on a disposed scope are cleaned up immediately.

`app.resources` belongs to the app's browser lifecycle and is not request
scoped. Register layout subscriptions, including subscriptions to long-lived app
state, with the layout context. Existing server layouts using `app.resources`
for these subscriptions must migrate; captured subscriptions are not detected
automatically.
