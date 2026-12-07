# Yvee capabilities and acceptance guide

This is the maintained summary of what Yvee provides in the current 0.2.1
candidate. It describes capabilities and their acceptance guidelines, not the
sequence of implementation work. See the [support policy](support-policy.md),
the [0.2.1 release notes](release-notes-0.2.1.md), and the
[0.2.1 release record](release-process-0.2.1.md#yvee-021-release-record).

The labels below distinguish the public contract from features that still need
more evidence:

- **Core** — documented behavior in Yvee's current API.
- **Experimental** — available for evaluation, but its API or acceptance is
  still provisional.
- **Application-owned** — a recipe or example pattern; Yvee does not provide a
  general framework API or guarantee for it.
- **Out of scope** — not a supported capability in this release scope.

## At a glance

Yvee is a dependency-free TypeScript UI framework with reactive state, a TSX
and DOM renderer, client-side routing, request-scoped server rendering, and
browser data helpers. Its package exposes shared root, browser, server, and JSX
runtime entry points. Applications can compose these pieces into browser or
Bun-hosted SSR sites while keeping transport, authentication, deployment, and
many data policies in application code.

## Public API and TSX authoring

**What Yvee provides — Core.** Yvee supports the automatic TypeScript JSX
runtime through `jsxImportSource: "yvee"`, with typed components and DOM
elements. The `yvee`, `yvee/browser`, `yvee/server`, and `yvee/jsx-runtime`
package paths provide the corresponding application and JSX surfaces. Shared
page, route, state, and DOM identities can be used across the root and platform
entries. The browser query helpers are distributed separately as `@yvee/qt`.

**Acceptance guideline.** Documented imports and examples compile against the
packed package, declarations match runtime exports, and the root/browser/server
entries preserve shared class identity. New stable names follow the API policy;
experimental additions are labeled as such. See the [API reference](api-reference.md),
[platform entries](platform-entries.md), and [component library guide](component-libraries.md).

## Reactive state and resource ownership

**What Yvee provides — Core.** `State`, `RecState`, and `SetState` represent
explicitly updated values. `Derived` and state hooks subscribe to declared
sources; batching coalesces work, and `flush()` lets callers await settled
updates. `StateEffect` supplies cancellation and a current-run check for
overlapping asynchronous work. Component, page, and app resource scopes own
subscriptions and registered cleanup. Plain objects and arrays are not deeply
observed: replace a reference or use the provided record and set operations to
notify subscribers.

**Acceptance guideline.** Repeated writes, equality, batch ordering, asynchronous
updates, errors, and disposal have deterministic tests. Disposed owners stop
notifying, and stale asynchronous work cannot update a replacement view. Keep
the documented explicit-dependency and array-mutation rules visible. See
[state](state.md), [identity](identity.md), and [scopes](scopes.md).

## TSX rendering and component lifecycle

**What Yvee provides — Core.** Yvee renders text, components, arrays, fragments,
and supported DOM elements in the browser and on the server. Keyed lists retain
the identity of matching items through reorder and removal. DOM attributes,
events, refs, class/style updates, SVG, forms, and custom elements use browser
semantics. Component and page owners provide explicit cleanup boundaries for
bindings and resources. An experimental component error boundary is available.

**Acceptance guideline.** Browser and server output agree on supported child
values; keyed updates preserve intended node, input, and component identity;
removed owners release their bindings and resources; failed construction still
cleans up acquired resources. See [rendering](rendering.md), [identity](identity.md),
and [accessibility](accessibility.md).

## Routes and browser navigation

**What Yvee provides — Core.** Applications register pages against route
patterns, load route data, use guards and redirects, and navigate with browser
history. Base paths, nested page regions, lazy modules, route errors, and
navigation cancellation are supported. Route head and stylesheet changes are
staged with navigation; the displayed route controls focus and announcements.
`defineRoute` and explicit `preloadRegion` are **Experimental**. Regions are
view structure within a page, not URL routes.

**Acceptance guideline.** Only the latest valid navigation commits. Redirects,
denials, errors, back/forward navigation, direct deep links, focus, and
stylesheet success or failure retain the documented behavior across the
configured browser engines. See [routing](routing.md) and [asset policy](assets.md).

## Server rendering, client startup, and document metadata

**What Yvee provides — Core.** `ServerYvee` renders route HTML with its HTTP
status and can receive request URL, data, abort signal, and CSP nonce. Request
data and resources are isolated per render. A browser mount adopts matching
server-rendered DOM nodes and attaches client behavior; it does not continue
server JavaScript objects or resource scopes. A mismatch replaces mount content.
Applications can also render route HTML for static hosting. `Seo` metadata
composition is **Experimental**; its final concurrent SSR, hydration, and
three-engine navigation acceptance remains open.

**Acceptance guideline.** Concurrent requests cannot share request data or
metadata; text and attributes are escaped; status, error page, and head output
match the selected route; browser startup follows the documented adoption and
mismatch behavior. Before treating `Seo` as accepted, verify concurrent route
data, canonical ownership, escaping, real error status, hydration, cancellation,
and route changes in all configured engines. Streaming, islands, and partial
hydration are out of scope. See [rendering](rendering.md) and [server entries](platform-entries.md).

## Network, persistence, and analytics

**What Yvee provides — Core.** `requestJSON` validates responses through a
caller-supplied predicate and supports injected fetch, cancellation, CSRF
options, and bounded retries. Exponential-backoff retry options are
**Experimental**. Form, WebSocket, and event-stream helpers are available.
`local` and `session` provide browser storage with validation,
versioning, migrations, and storage-event watching; IndexedDB is available for
larger structured records. Storage remains same-origin and application-owned.
The **Experimental** opt-in analytics callback reports committed page views;
Yvee does not send analytics requests itself. The example collector and its
hosting are separate from the framework API.

**Acceptance guideline.** Invalid responses and persisted values are rejected at
the application boundary; aborted or superseded requests do not replace newer
state; blocked storage and malformed data follow documented error behavior.
Analytics tests pin exact events for mount, hydration, navigation, history,
redirects, denial, cancellation, and address-only changes, and callback failures
do not interrupt navigation. Yvee does not provide a general request cache,
pagination, or mutation layer. See [data](data.md) and
[state](state.md).

## Public offline pages

**What Yvee provides — Experimental.** The opt-in `yvee/service-worker`
entry registers an application-provided worker and supports a scoped public
offline fallback and explicit public assets. Applications own their worker,
files, and deployment. This is not a general offline application or PWA system.

**Acceptance guideline.** The deployed worker installs only explicitly public
resources, preserves an active version when an update fails, and leaves private
data outside its cache. Browser and packed-package acceptance for this addition
remains pending. See [service workers](workers.md).

## Security, privacy, forms, and accessibility

**What Yvee provides — Core.** Server-rendered text and attributes are escaped;
string event handlers and `srcdoc` are rejected, and URL attributes follow a
documented scheme policy. Request helpers offer explicit CSRF behavior. The
renderer emits native HTML semantics and leaves validation, keyboard
activation, and live input editing to the browser. Route navigation includes
focus and announcement behavior. Yvee does not sanitize arbitrary HTML or
untrusted CSS/JavaScript, and client-side guards are not server authorization.

**Acceptance guideline.** Keep adversarial SSR/browser cases for escaping,
unsafe URLs, redirects, request origins, and serialized public data. Forms and
reference routes retain native keyboard and validation behavior in the
configured browsers. Accessibility checks describe the fixtures they cover;
they do not establish framework-wide WCAG conformance or certify installed
Safari, mobile browsers, or embedded WebViews. See [rendering trust and CSP](rendering.md#rendering-trust-and-csp),
[data](data.md), [routing](routing.md), and [accessibility](accessibility.md).

## Build, package, and deployment

**What Yvee provides — Core.** The package build uses Bun and the tested Oven
integration. Browser and server output graphs are checked separately; lazy
routes can produce chunks, and route stylesheets are declared through head
links and awaited before route activation. The repository includes a Bun HTTP
SSR adapter and static HTML recipes. Applications own their host fallback,
cache policy, and asset publication. The tested file-backed CSS asset recipe
requires an application copy step; automatic CSS URL rewriting is not claimed.

**Acceptance guideline.** Reproducible builds and packed npm/Bun consumers
resolve documented entries and types. Root and nested base paths, emitted
chunks, route CSS, missing-chunk recovery, and copied assets behave as described.
Claims name the exact tested tool and browser targets; they do not imply support
for arbitrary bundlers or hosting providers. See [build and migration](build-and-migration.md),
[assets](assets.md), and [support policy](support-policy.md).

## Tests, examples, and performance evidence

**What Yvee provides.** The repository carries unit, type, package-consumer,
browser, SSR, and production-build checks, plus runnable examples for common
application patterns. Performance checks measure Yvee's own package graph, SSR,
keyed rendering, and selected browser workloads. Bundle size is a release gate;
timing measurements are workload-specific and advisory. These checks are
evidence for named fixtures and tool versions, not blanket performance or
leak-freedom guarantees.

**Acceptance guideline.** Each public behavior has a focused regression test or
an explicit scope decision. Required checks run against the exact source or
candidate being described, with skips and limitations reported. Examples
compile and exercise public APIs rather than implying additional framework
features. See [testing](testing.md), [support policy](support-policy.md), and
the runnable [examples](../examples/README.md).

## Current boundaries

Yvee does not provide a generic plugin registry, HMR workflow, DevTools
inspector, scaffolder, compiler optimization, framework-owned transitions,
automatic intent/viewport prefetch, generic query or mutation cache, or a
general offline/PWA system. Rossa client/schema/full-stack integration,
Xessa, Ahrra/WebView, and Herrah deployment are not supported integration
claims for this release scope. A recipe or example that uses an application
adapter does not add that behavior to Yvee's core contract.

## Maintaining this page

Write capability sections in the present tense. For each addition, record what
the public API or supported recipe provides, label it Core, Experimental,
Application-owned, or Out of scope, and keep a short observable acceptance
guideline with links to the detailed documentation and evidence. Promote an
experimental capability only after its stated acceptance is met; update or
remove claims when behavior or scope changes. Keep implementation chronology in
the archived roadmap and reports, not here.
