# API reference

The package root `yvee` re-exports the groups below. Browser-only helpers need
browser globals when called; importing their modules is safe during SSR. Types
are compile-time contracts unless a runtime validator is explicitly described.
Public signatures are authoritative; internal source paths are not stable
subpath imports.

**0.2.0 compatibility:** The 257 names in the initial v0.2.0 API inventory
are stable from this release, including their documented signatures, types and
behavior. Later experimental additions remain explicitly labeled and do not
receive that stability promise. This is a stricter-than-usual
compatibility promise for a pre-1.0 package: future 0.x releases must not make
intentional breaking changes. New APIs require owner inclusion in the stable
inventory or a visible `experimental` label. `QState` and `eventStream` remain
available and deprecated; removals require a major release under the
[versioning and deprecation policy](build-and-migration.md#compatibility-and-migration).

For usage guidance see [Getting started](getting-started.md), [State](state.md),
[Scopes](scopes.md), [Routing](routing.md), [Rendering](rendering.md) and
[Data](data.md).

## Extension points and ownership

The stable extension points are the documented package APIs in this reference
and the v0.2.0 compatibility inventory above. Use `Page.fetch`, `body` and
`head`, route registration and guards to supply application behavior; use the
browser/server entries to choose where an app runs. Fetch and guard callbacks
receive abort signals, but cancellation is cooperative: application transports
must honor the signal. Request helpers accept a custom fetch implementation
when an application needs to compose transport behavior.

For rendering, use TSX/`DOM`, documented attributes and events, custom element
types, or the public element helpers. `setContentRenderer()` is a module-level
override used by the `$` helpers, not an app-scoped plugin slot; its returned
cleanup function clears only the renderer it installed. Treat this shared
configuration as one owner per package instance and avoid competing installations.
The renderer's internal scheduler, binding tables and ownership maps are not
extension contracts.

Yvee does not currently provide a generic plugin registry, framework/bundler
plugin, static deployment adapter, or stable development instrumentation hook.
Use the documented browser/server facades, application fetch callbacks and
ordinary build-tool configuration instead. Later additions such as
`defineRoute`, `preloadRegion`, `ErrorBoundary`, retry backoff and request
diagnostics remain explicitly experimental unless the owner adds them to the
stable inventory.

## App, page and routing

| Export | Description |
| --- | --- |
| `Yvee<TData>` | Creates an app with typed data, routes, guards, loading state, head defaults, sockets and client/server rendering. Use `render()` in a browser or as a callable server renderer, `server()` for explicit SSR, `renderHTML()` for one URL, `listPaths()` for export, and `dispose()` to release the current mount. |
| `YveeOptions` | App construction settings: route `base`, browser `history`, stable root `id`, browser entry `client` (defaults to `.`, resolving to `./index.js` relative to the base) and optional `index` script URL added through the head `js` list. |
| `MountOptions<TData>` | Browser mount settings for root `id`, client `data`, wrapper `class`, hydration and CSP `nonce`. |
| `RenderResult<TData>` | Callable server renderer that also behaves as the browser mount promise. `then`, `catch` and `finally` are available for client startup, and `app` is the producing `Yvee` instance for `listPaths()`/`listRoutes()` introspection from built entries. |
| `Layout` | Async-capable function that wraps the root content state in a DOM context. |
| `Page<TData>` | Base route controller. Override `fetch`, `body` and `head`; each instance has URL/params/data/status/error and a `resources` disposal scope. |
| `PageFetchContext<TData>` | Fetch input: parsed Yvee URL, string params, request data, abort signal and page-owned resources. |
| `MissingPage` | Default 404 controller rendered when no page route matches, unless the app registers another page for that status. |
| `FailurePage` | Default 500 controller rendered after a page load/render failure when no custom error page applies. |
| `page(path)` / `route(path)` | Class decorators that register page route metadata; `route` is the common page alias. Registration occurs when the decorated class is passed to `app.register()`. |
| `error(status)` | Class decorator that associates a controller with an HTTP error status for later app registration. |
| `socketRoute(path)` | Decorator that registers a WebSocket controller route when its class is registered with the app. |
| `RouteBook` | Stores page and socket route registrations, matches paths and lists registered entries. |
| `RouteEntry<T>` | One registered route's pattern, transport and controller type. |
| `Constructor<T>` | Constructor type used by route registration APIs. |
| `Transport` | Route kind: `page` or `socket`. |
| `interpolate(pattern, params)` | Fills named route segments from supplied parameter values. |
| `defineRoute(path)` | **Experimental.** Normalizes and validates one existing route pattern, then exposes its literal `path` and a typed `.to(params)` URL builder. |
| `RouteParamNames<Path>` / `RouteParams<Path>` / `DefinedRoute<Path>` | **Experimental.** Extract whole-segment `:name` parameters and describe the route builder. |
| `toURL(value)` | Parses a string or URL into Yvee's normalized path, search, hash and query parameters. |
| `normalizePath(path)` | Normalizes leading, repeated and trailing slashes in a route path. |
| `YveeURL` | Parsed URL shape containing normalized `path`, `search`, `hash`, and `URLSearchParams`. |
| `buildReturnTo(url, to)` | Adds a rejected destination URL to a target URL as its `returnTo` query parameter. |
| `readReturnTo(url)` | Reads and validates a `returnTo` destination from a URL; returns `undefined` when absent or invalid. |
| `GuardContextInput<TApp,TPage,TData>` | Input shape accepted by the guard runner when constructing a `GuardContext`. |
| `GuardRedirect` | Redirect result shape, including destination and optional replace/return-to settings. |
| `RegionGuard<TApp,TPage,TData>` | Guard callback type for a region transition. |
| `RegionGuardContext<TApp,TPage,TData>` | Guard context extended with the region transition details. |

### Nested regions

| Export | Description |
| --- | --- |
| `RegionCache` | Per-page region cache interface with `get()` and `set(value)`; values are retained under the page's documented keep-alive behavior. |
| `RegionModule` | Lazy region module with a `default({ page, cache })` renderer and optional head contribution. |
| `RegionLoader` | Async loader that resolves a `RegionModule`. |
| `preloadRegion(page, id, options?)` | **Experimental.** Explicitly preloads one region module and up to eight static stylesheet URLs by default (hard cap 16); does not render or change navigation state. Abort stops waiting and future stylesheet hints, not a native module download. |
| `PreloadRegionOptions` | **Experimental.** Optional `AbortSignal` and bounded `maxStyles` setting for `preloadRegion`. |
| `RegionLeaveContext<TData>` | Page region-leave hook context containing source/target ids, target URL, params, data and page-lifetime signal. |
| `RegionEnterContext` | Page region-enter hook context containing the settled region id. |
| `regionLevel(options)` | Marks a level configuration with lazy shared chrome and child views for `regionTree`. |
| `RegionLevelOptions` | Chrome loader, optional default view and child view loaders accepted by `regionLevel`. |
| `RegionLevel` | Marked level configuration returned by `regionLevel`. |
| `regionTree(entries)` | Flattens plain loaders and marked levels into the flat region loader map used by `Page.regions`. |
| `RegionLevelMetadata` | Metadata for a level id: its default view and declared view segments. |
| `RegionChromeContext` | Context passed to a level chrome renderer: owning page, region cache and child outlet. |
| `RegionChromeModule` | Lazy level chrome module with a default outlet renderer and optional head contribution. |
| `RegionChromeLoader` | Async loader resolving a `RegionChromeModule`. |
| `regionLevelIds(regions)` | Returns level ids recorded by `regionTree`, in declaration order. |
| `defaultViewFor(regions, regionId)` | Returns a recorded level's default view, or `undefined` for other ids. |

`RouteMatch` exists in `src/yvee/routing/routes.ts` but is not exported from the
package root; treat it as internal.

`defineRoute`, `RouteParamNames`, `RouteParams` and `DefinedRoute` are
experimental additions outside the stable inventory. The builder checks
parameter names and required values at compile time and URL-encodes `string | number`
values; matching still produces string params at runtime. It does not verify
route registration or page data schemas, and callers append query strings and
hashes themselves.

## Guards

| Export | Description |
| --- | --- |
| `Guard<TApp,TPage,TData>` | Sync or async route decision callback. It can allow, stop or redirect based on the supplied context. |
| `GuardContext<TApp,TPage,TData>` | Per-transition app, page, URL, readonly string params, data and abort signal. Generic data types describe values supplied by the application; they do not validate runtime data. |
| `GuardResult` | `allow`, `stop`, `redirect` with optional replace behavior, or `void` to continue. |
| `GuardApp<TData>` | Minimal app shape with data and reactive URL for guard typing. |
| `GuardFactory<Args,Context>` | Typed factory for producing reusable guards from configuration. |
| `createGuard(factory)` | Preserves a typed factory for guards that capture application configuration. |
| `use(...guards)` | Class decorator attaching guards to a page controller in declaration order. |
| `requireGuard(predicate, fallback)` | Allows when a boolean predicate passes; otherwise returns a stop or configured/context-derived redirect. |
| `allGuards(...guards)` | Runs guards sequentially and returns the first stop/redirect decision. Checks cancellation around each guard. |
| `whenGuard(predicate, guard)` | Runs a guard only when its condition passes. |
| `paramsGuard(validators, fallback)` | Requires each named route parameter string to exist and pass its sync/async validator before page fetch; it accepts or rejects and does not parse or transform params. |
| `ContextGuard<Context>` | Guard function type for a chosen context shape. |
| `GuardPredicate<Context>` | Sync or async predicate used by conditional guard helpers. |
| `GuardFallback<Context>` | Stop/redirect result or a callback that derives one from guard context. |
| `GuardRejection` | Stop or redirect subset of `GuardResult`. |

Client guards are destination entry checks. Unsaved-change departure checks,
session readiness and active-route revalidation are future design work described
in [guard-design.md](guard-design.md).

## Server rendering and document head

| Export | Description |
| --- | --- |
| `ServerOptions<TData>` | SSR app options including document root metadata, data defaults, a per-request `dataFactory`, and an optional inclusive `maxOutputBytes` limit for uncompressed UTF-8 document output. |
| `ServerOutputLimitError` | Error exported from `yvee` and `yvee/server` when a bounded SSR render exceeds `maxOutputBytes`; it exposes the configured limit. |
| `ServerRequest<TData>` | One render request: URL, optional data/error, CSP nonce and abort signal. |
| `ServerStatusResult` | `{ html, status, reason? }` returned by `ServerRenderer.withStatus()`. `reason` is `"guard-stop"` only when a guard stopped the page and the 403 error result was rendered. |
| `ServerDataContext<TData>` | Request data-factory input with normalized signal and `onDispose` registration. |
| `ServerRenderer<TData>` | Callable HTML renderer with `withStatus()` for the HTML, status and optional guard-stop reason. Request URLs are normalized to root-relative paths; malformed and traversal-like input renders `404` rather than throwing. |
| `HeadConfig` | Document metadata and resources: title, base, meta, links, scripts, styles, CSS/JS URLs and reactive DOM elements. `./`/`../` asset values in link `href`, `css`, `js` and script `src` resolve against the head `base` when emitted. |
| `HeadResult` | Head input accepted from a page or app: `HeadConfig`, DOM node, trusted style string, or nothing. |
| `HeadDefaults` | Accumulates app-level head values; `head()` adds defaults inherited by page head values. |
| `applyHead(config, owner, options)` | Mounts owned head nodes in a browser and returns a cleanup object with stylesheet readiness, deferred activation and cancellation. |
| `serializePayload(value)` | Safely serializes JSON-compatible bootstrap data for an HTML script context. |
| `renderJSONScript(value, { id, nonce })` | Produces a non-executable JSON script element with escaped payload and optional CSP nonce. |

SSR copies/freezes plain data as documented in
[SSR request ownership](rendering.md#ssr-request-ownership). `snapshotData` is an
internal helper and is not a supported package export.

## Reactive state, references and lifecycle

| Export | Description |
| --- | --- |
| `State<T>(value, options)` | Creates a reactive value with `Object.is` equality by default, async `flush()`, optional error reporting and abort signal. |
| `RecState<T>(record)` | Creates reactive record state with key-level `set`, `delete` and `entries` operations. |
| `SetState<T>(values)` | Creates reactive set state with `add`, `delete`, `has` and `clear` operations. |
| `QState<T>(value, verify?)` | Deprecated compatibility constructor. Defaults to notifying every assignment; prefer `State(value, { equals: false })`. |
| `Stateful<T>` | Concrete event-target implementation behind `State`; most consumers should use the factory. |
| `StateOptions<T>` | State equality, error callback and event-listener options. Equality callbacks return true to keep the existing value. |
| `Equality<T>` | Comparator contract used by state assignments. |
| `shallowEqual(a, b)` | Compares own enumerable string/symbol properties one level deep using `Object.is`. |
| `IStateful<T>` | Read/write state interface with `value`, structured `clone` and async `flush`. |
| `IRecStateful<T>` | `IStateful` plus record mutation methods. |
| `ISetStateful<T>` | `IStateful<Set<T>>` plus set mutation methods. |
| `Derived(inputs, compute, options)` | Creates read-only derived state from explicit dependencies. Await installation; calculations are synchronous. Call `dispose()` or attach a scope/signal. |
| `DerivedValue<T>` | Read-only derived state interface with `value`, `clone`, `flush` and `dispose`. |
| `DerivedOptions<T>` | State equality/error options plus optional disposal scope. |
| `StateHook(callback, states, options)` | Subscribes to state changes, optionally runs initially, and returns cleanup. |
| `StateLoaded(callback, states, options)` | Runs after current successful state bindings/hooks and returns cleanup. |
| `StateEffect(callback, states, options)` | Runs cooperative async work with a signal/currentness check; newer updates abort earlier work. |
| `StateHookOptions` | Subscription ID, initial-run flag, abort signal and disposal scope. |
| `StateUpdate` | Update signal and `isCurrent()` check supplied to effect/binding callbacks. |
| `hook(...)` / `loaded(...)` | Legacy tuple helpers for registering ordinary or post-load hooks. |
| `batch(callback)` | Synchronous nestable update batch; values change immediately, subscribers run after the outer callback. |
| `DisposalScope` | Owns cleanups, listeners, timers and closeable/disposable resources; idempotent disposal runs cleanups in reverse order. |
| `Cleanup` | Synchronous zero-argument cleanup callback. |
| `Disposable` | Object with a `dispose()` or `close()` method accepted by a disposal scope. |
| `RefState<T>` | Mutable reference state that emits an `updated` event on identity changes. |
| `Ref<T>` | Mutable holder for an element reference, available through `.element` and `.$`. |
| `useRef<T>()` | Creates an empty typed element reference. |

## Scopes and stored objects

| Export | Description |
| --- | --- |
| `Scope.register(config)` | Registers named plain objects in the package-wide scope registry; names cannot be registered twice. |
| `Scope.use<T>(name)` | Retrieves a registered object. Generic typing is an assertion and does not validate runtime shape. |
| `Scope.create(config)` | Creates an independent sealed scope container, suitable for request-owned services when passed explicitly. |
| `ScopeSet<C>` | Typed handle for using scopes from a known configuration. |
| `Field.register(config)` / `Field.use(name)` | Registers scopes or creates typed standard field decorators resolved when instances are constructed. |
| `ScopeDecorator<V>` | Standard class-field decorator type used by `Field`. |
| `ScopeProxy<T>` | Typed property proxy returned by a field-scope handle. |
| `FieldScopeSet<C>` | Typed decorator set for one registered scope. |
| `Stored<T>` | Legacy shallow-sealed object helper with one-time `bind`, nested `set`, `safe` and a callback wrapper `fn`. It is not reactive storage. |
| `successStatus<T>` | Generic success response shape with `success`, `data` and optional `message`. |
| `errorStatus` | Generic error response shape with `success` and an `error` record. |
| `statefulValue<T>` | Mapped tuple type that replaces each `IStateful<U>` entry with its value type `U`. |
| `SetStateful<T>` | Concrete `Stateful<Set<T>>` implementation used by `SetState`. |
| `RecStateful<T>` | Concrete `Stateful<T>` implementation used by `RecState`. |
| `StateFeedbackError` | Error reported when a state's configured feedback notification limit suppresses further notifications. |

## Browser storage, IndexedDB and network

| Export | Description |
| --- | --- |
| `BrowserStore` | JSON wrapper for local or session storage with staged/immediate writes, versioned values and cross-document watchers. |
| `local` / `session` | Preconfigured `BrowserStore` instances for `localStorage` and `sessionStorage`. |
| `readCookie(name)` | Reads a named browser cookie, returning `undefined` when no document or cookie is available. |
| `StoredValue<T>` | Staged JSON value. Assign/set changes memory; `save()` persists and `remove()` deletes its key. |
| `VersionedValue<T>` | Validated versioned-key accessor with sequential migrations, fallback, set/remove and event watching. |
| `StorageSchema<T>` | Version, type-guard validator, fallback factory and destination-version migration map. |
| `StorageChange` | Native storage-event key and raw old/new JSON strings. |
| `StorageWatchOptions` | Abort signal or disposal scope for a storage-event listener. |
| `IndexedDatabase.open(name, version, schemas, options)` | Opens/upgrades a browser IndexedDB database and returns repositories for registered schema objects. Call `close()` to release the connection. |
| `OpenOptions` | IndexedDB factory override, blocked-upgrade callback and synchronous upgrade transaction callback. |
| `Schema<T>` | Typed object-store schema with one primary column, write-time validation defaults and index declarations. IndexedDB reads trust records already stored and do not revalidate them. |
| `Column` / `ColumnType` | IndexedDB field definition and its supported value-type name. |
| `t` | Column builders: text, safe integer, finite number, boolean, timestamp, structured-clone JSON and generated serial key. |
| `DbRepository<T>` | Async store operations: insert/put/find/findAll/index query/count/update/delete/clear. Each operation uses its own transaction; read results are typed as `T` without revalidation. |
| `requestJSON<T>(input, options)` | Fetches and parses JSON, checks HTTP status, validates through a caller type predicate, forwards cancellation and supports bounded safe-method retries. |
| `JSONRequestOptions<T>` | Fetch options plus required validator, optional retry policy/custom fetch implementation, and an experimental `onDiagnostic` callback for redacted failure details. |
| `RequestRetry` | Additional-attempt count, fixed delay, and optional experimental exponential backoff for eligible safe methods. |
| `HTTPError` | Error carrying the non-success `Response` from `requestJSON`. |
| `CsrfOptions` | Request CSRF configuration for token header/body field, minting endpoint and allowed origins. |
| `requestForm<T>(url, options)` | Submits a JSON or `FormData` body and resolves to a success/error result without throwing. Optional `validate` checks parsed success JSON; without it `T` is a caller assertion. |
| `FormRequestOptions<T>` | Request body/data, optional type guard, CSRF, fetch override, standard request options and experimental `diagnostics: true` opt-in. |
| `FormResult<T>` | Non-throwing form result with status, optional typed success data and optional error text. Its experimental `diagnostic` field appears only for opted-in failures. |
| `SocketHub` | App-owned WebSocket route loader, reconnect policy, unload and close-all manager. |
| `SocketController` | Base route controller with lifecycle callbacks, JSON sending and typed/validated message handling. |
| `SocketConnectionState` | Connection state type exposed by `SocketController.state`: `connecting`, `open` or `closed`. |
| `SocketLoadOptions` | Socket abort signal and optional bounded reconnect policy. |
| `JsonMessageOptions<T>` | Socket payload type guard and parse/validation/handler error callback. |
| `MessageFailure` | Socket error phase: parse, validation or handler. |
| `eventStreams(url, handlers, options)` | Opens a dedicated native EventSource and closes it with its returned stream or abort signal. |
| `StreamHandlers` | Named native EventSource callbacks. |
| `StreamOptions` | Native EventSource credentials plus optional abort signal. |
| `EventStream` | Explicit shared EventSource owner; closing an owner releases only its callbacks and the last owner closes the shared connection. |
| `eventStream(...)` | Deprecated shared-stream convenience alias; prefer `eventStreams` for dedicated connections. |
| `EventMap` | Record of named EventSource handlers used by `EventStream`. |

`RequestRetry` uses a fixed, abortable `delayMs` by default (100 ms when
omitted). Its experimental `backoff: "exponential"` mode grows from that base,
caps waits at `maxDelayMs` (30,000 ms by default), and applies full jitter by
default; `jitter: false` selects deterministic delays. These fields and this
backoff behavior are experimental; retries remain limited to bodyless GET,
HEAD and OPTIONS requests.

The experimental `JSONRequestOptions.onDiagnostic` callback and
`FormRequestOptions.diagnostics` opt-in report only a failure category and, for
HTTP failures, the status. They omit URLs, headers, bodies, raw messages and
causes; existing thrown errors and default `FormResult` shapes are unchanged.

See the [IndexedDB guide](../src/core/indexeddb/README.md) for schema examples
and data lifetime guidance. IndexedDB remains browser-managed persistent storage;
application expiry requires explicit deletion.

## JSX runtime

Automatic-runtime output is resolved through `jsxImportSource: "yvee"`. These
subpaths are package exports selected by TypeScript and Bun; application code
does not import them by hand. Children remain rest arguments, are never placed
on `props`, and a `key` stays in the attribute object.

| Export | Description |
| --- | --- |
| `yvee/jsx-runtime` | Production runtime used by automatic JSX: `jsx`, `jsxs` and `Fragment`. |
| `yvee/jsx-dev-runtime` | Development runtime: `jsxDEV` and `Fragment`. Debug source/self arguments are accepted and ignored. |

The root entry also re-exports these helpers (`jsx`, `jsxs`, `jsxDEV`,
`Fragment`) plus the `JSX` type namespace so a single `dist/index.d.ts` covers
both entries.

## Browser and server entry-only exports

These names are exported only by their platform subpath. Other names reachable
from `yvee/browser` and `yvee/server` are described in the root tables above.

| Export | Package subpath | Description |
| --- | --- | --- |
| `BrowserYvee` | `yvee/browser` | Browser app class with explicit `mount()`/`dispose()` lifecycle and hydration support; see [platform entries](platform-entries.md#browser-app). |
| `BrowserYveeOptions` | `yvee/browser` | Constructor options: `base`, root `id`, and browser `history` selection. |
| `ServerYvee` | `yvee/server` | Request-oriented app class for HTML and status rendering without mounting browser code; see [platform entries](platform-entries.md#server-app). |
| `ServerYveeOptions` | `yvee/server` | Constructor options: `base`, root `id`, client entry URL, and stylesheet/index URL. |

## DOM, TSX and browser element helpers

| Export | Description |
| --- | --- |
| `DOM` / `DOMNode` | Renderer node containing tag, attributes and child contexts; usually created through TSX. |
| `dom` | Classic JSX element factory for the legacy `"jsx": "react"` setup; the renderer itself also exposes it. |
| `frag` | Classic JSX fragment factory for the legacy setup that groups children without a wrapper element. |
| `DOMAttr` | Attribute/event shape accepted by renderer nodes. |
| `DOMComponentAttr` | Base custom component attribute shape, including framework event bindings and element references. |
| `EAttr` | Renderer attribute shape for intrinsic elements, extending component attributes with native DOM attributes. |
| `DOMEvents<T>` | Typed event callback map for supported DOM events on an element type. |
| `c_events<T>` | Event callback properties shared by the element attribute interfaces. |
| `DOMValue<T>` | Static or reactive DOM attribute value type. |
| `DOMRenderable` / `DOMContext` | Values and promise-capable contexts accepted as DOM children. |
| `DOMComponent<Props>` / `DOMComponentProps<Props>` | Typed function component and its attributes/custom props. |
| `ErrorBoundary` / `ErrorBoundaryProps` | **Experimental.** Component boundary for rejected async construction and promise-valued contexts returned by its lazy `render` callback; route error pages and SSR status remain separate. |
| `DVal<T>` | Reactive or direct DOM value contract used by attributes and children. |
| `renderDom(value, idm?)` | Converts a DOM tree into markup plus deferred browser binding instructions. |
| `RenderedDOM` / `renderedDom` | Markup, binding instructions and optional root ID returned from rendering. Lowercase alias is retained for compatibility. |
| `$<Element>(selector, parent?)` | Queries one element and wraps it in `Elem`; returns undefined when no match or when no document exists. It also wraps an existing element directly. |
| `Elem<Element>` | Chainable browser element wrapper for class, event, content, query, animation and attribute/property operations. Its `.value` getter and setter access the live DOM property; JSX and reactive `value` attributes update the HTML attribute/default instead. `insert().sanitizedHTML(source, callback)` inserts a sanitizer-produced `DocumentFragment` directly; the application owns the sanitizer and policy. `insert().unsafeHTML()` inserts trusted raw markup, and deprecated `insert().HTML()` is its compatibility alias. Raw property APIs also require trusted input. |
| `Elements` / `TagNames` | Union types of supported HTML/SVG element instances and tag names. |
| `_$` / `$_` | Optional and required `Elem` wrapper aliases. |
| `Toggled(condition, value, otherwise?)` | Returns one of two values according to a boolean condition. |
| `setContentRenderer(renderer)` | Installs an application content renderer for `$` helpers and returns a conditional reset function. |
| `renderContent(value, parentId?)` | Renders through the configured content renderer or escapes a value as text by default. |
| `ContentRenderer` / `RenderedContent` | Renderer callback and its HTML plus optional async commit operation. |
| `CSSStyle` | Style-object type accepted by element helpers. |
| `ElementAttributes` | Mapping from HTML/SVG tag names to their typed attribute interfaces. |
| `getElementById(id)` | Typed `document.getElementById` helper returning an `Elements` value. |
| `IDNotConnected()` | Reports ids referenced by the page that are not currently connected (used by element helpers). |

The root entry also re-exports typed HTML/SVG attributes, DOM event types, style
values and the `$` query/class/attribute/event/animation helpers.

The individual intrinsic attribute interfaces are also exported. Each is the
typed attribute shape for the corresponding HTML element; common fields are
inherited from `IntrinsicAttr` and element-specific fields follow that element's
DOM attributes. The exact exported names are `aAttr`, `areaAttr`, `audioAttr`,
`baseAttr`, `blockquoteAttr`, `buttonAttr`, `canvasAttr`, `colAttr`,
`colgroupAttr`, `contenteditableAttr`, `dataAttr`, `delAttr`, `detailsAttr`,
`dialogAttr`, `embedAttr`, `fieldsetAttr`, `formAttr`, `iframeAttr`, `imgAttr`,
`inputAttr`, `insAttr`, `labelAttr`, `liAttr`, `linkAttr`, `mapAttr`, `menuAttr`,
`metaAttr`, `meterAttr`, `objectAttr`, `olAttr`, `optgroupAttr`, `optionAttr`,
`outputAttr`, `paramAttr`, `progressAttr`, `qAttr`, `scriptAttr`, `selectAttr`,
`sourceAttr`, `styleAttr`, `tdAttr`, `textareaAttr`, `thAttr`, `timeAttr`,
`trackAttr` and `videoAttr`. `IntrinsicAttr` is the common intrinsic element
attribute base. `SVGAttributes` maps SVG attribute names to their value types;
`svgAttr`, `svgIntrinsicAttr` and `svgETextAttr` provide exported SVG attribute
shapes used by the renderer. `DOMComponentAttr`, `EAttr`, `c_events` and
`DOMEvents` describe the component, intrinsic-element and event portions of
those shapes.

`ATTR` serializes renderer attribute records, and `attr_value(value,
attributeName?)` serializes one attribute value. These are lower-level renderer
exports. `isClient` reports whether the current runtime has a `window` global.
`renderDomWithBudget(node, idm?, budget?, signal?)` is the output-budget-aware
renderer entry used by server rendering; ordinary callers can use `renderDom`.

### Keyed lists

| Export | Description |
| --- | --- |
| `keyed(source, options)` | Creates an opaque keyed-list child descriptor from a stateful readonly item array and key/render callbacks. |
| `KeyedList` | Opaque descriptor accepted as a DOM child. |
| `KeyedListKey` | String or number key type accepted by a keyed list. |
| `KeyedRow<T>` | Row renderer input containing readonly stateful item and index values. |
| `KeyedListOptions<T>` | Key selector and row renderer callbacks supplied to `keyed`. |
| `KeyedListSource<T>` | Readonly stateful source of a readonly item array. |
| `isKeyedList(value)` | Type guard for descriptors created by `keyed`; structural lookalikes are not accepted. |
| `getKeyedListDescriptor(value)` | Low-level renderer helper that retrieves a keyed descriptor's source and options. |
| `encodeKeyedListKey(key)` | Produces a deterministic type-tagged marker for a string or finite numeric key. |
| `validateKeyedListKeys(keys)` | Checks keys for supported types and duplicates; narrows the array to `KeyedListKey[]`. |

### Scoped element registry

| Export | Description |
| --- | --- |
| `registerScopedElement(key, element)` | Registers an element under a scoped renderer key for `getElementById` lookup. |
| `reserveScopedElement(key)` | Reserves a scoped renderer key before its element is registered. |
| `clearScopedElement(key)` | Clears the current element for a scoped key while retaining the reservation. |
| `unregisterScopedElement(key)` | Clears the element and releases its scoped key. |

### Internal renderer helpers

`Idm`, `OZ`, `Wizard`, `CTX`, `CATT`, `setNestedDOMRenderer`, `validateAttribute`
and `inlineContent` are implemented in source but are **not** exported from the
`yvee` root entry. They are lower-level renderer internals; ordinary applications
should use `Yvee.render` and the public helpers above.

`renderDomWithBudget`, `ATTR`, `attr_value`, `isKeyedList`,
`getKeyedListDescriptor`, `encodeKeyedListKey`, `validateKeyedListKeys` and the
scoped element registry functions above are currently root exports used by
lower-level rendering or DOM integration. Their presence here describes their
current signatures and behavior. These names are included in the owner-approved
v0.2.0 stable inventory even though most application code should use the higher-
level helpers above.

## Public API compatibility and deprecations

Import consumer APIs from `yvee`. `@/index` in repository source means the root
source entry during development; `@/yvee` is the narrower app source entry. The
package does not currently promise every source file as an importable package
subpath.

`QState` and `eventStream` remain for compatibility with deprecation guidance.
`Stored`, lowercase `renderedDom`, and lower-level DOM renderer exports remain
available but are less convenient than `Scope`/`State`, `renderDom`, and app
mounting respectively.

`QState` is deprecated; migrate to `State(value, { equals: false })` for its
historic always-notify default, or normal `State` for identity equality.
`eventStream` is also deprecated as described above. Neither alias is removed.
Storage's staged and immediate operations have distinct behavior and both remain
supported. Low-level exports are retained for compatibility; new application
code should use the documented entry points and avoid depending on private maps.

The owner-approved v0.2.0 stability policy covers the 257 names in the initial
package export inventory. `ErrorBoundary`, `ErrorBoundaryProps`,
`preloadRegion`, `PreloadRegionOptions`, `defineRoute`, `RouteParamNames`,
`RouteParams`, and `DefinedRoute` are later experimental additions.
The opt-in `RequestRetry` backoff fields and safe
request diagnostics are experimental and add no export name. Other new exports require owner-
approved stable inclusion or a visible `experimental` label; intentional
breaking changes and removals are reserved for 1.0.0 or a later major release.
See the [versioning and deprecation policy](build-and-migration.md#compatibility-and-migration).

`app.head()` accepts the same head result as `Page.head()`: a DOM node, a style
string, or a `HeadConfig` record. Use DOM nodes for shared markup and reactive
head attributes; existing record-based metadata remains supported.

## Version

This documentation targets planned `yvee@0.2.0` (not yet published). The package `exports` map exposes the
root entry (`import ... from "yvee"`) plus the automatic JSX runtime subpaths
(`yvee/jsx-runtime` and `yvee/jsx-dev-runtime`). Run `bun run test:types` in this
repository for consumer TSX, context inference and expected-invalid calls.
