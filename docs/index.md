# Yvee documentation

This index follows common tasks. The package root is `yvee`; source folders are
not stable package import paths. See [API reference](api-reference.md) for the
complete exported surface and [getting started](getting-started.md) for setup.

## Start and render

1. [Install and configure TSX](getting-started.md#install) with the automatic
   runtime (`jsx: "react-jsx"`, `jsxImportSource: "yvee"`).
2. Build a [first routed app](getting-started.md#quick-start) and mount it into
   an existing host element.
3. Learn the [component and DOM grammar](rendering.md#tsx-and-the-dom-renderer),
   including rest-argument children, state children and the current `$`
   browser-element helper. The [API reference](api-reference.md#reactive-state-references-and-lifecycle)
   lists element refs and their exported types.

## Add behavior

- [State, equality and scheduling](state.md): state factories, explicit derived
  dependencies, synchronous batching, asynchronous `flush()`, hooks and effects.
- [Resource ownership](state.md#resource-ownership): disposal scopes, page and
  app lifetimes, signals, refs and cleanup.
- [Routes, guards and regions](routing.md): page classes, history/base paths,
  return targets, route errors, nested regions and SPA focus behavior.
- [Forms and accessibility](accessibility.md): native browser semantics,
  interaction coverage, accessibility automation and platform limits.
- [Browser data and transports](data.md): storage, IndexedDB, JSON requests,
  WebSockets and event streams.

## Render and deploy

- [Server rendering and hydration](rendering.md#server-rendering): request
  data, status results, matching-node adoption, mismatch replacement, trust
  boundaries and CSP nonces.
- [Assets and nested deployments](assets.md): client entries, CSS head links,
  emitted JavaScript/CSS/chunks, path prefixes and failure behavior.
- [Build and migration notes](build-and-migration.md): Yvee's own package build,
  consumer builder choice, emitted CSS policy and compatibility direction.

## Project policies

- [Support policy](support-policy.md) — tested targets and approved 1.0 package
  compatibility boundaries; no broad untested-environment guarantee.
- [Security reporting policy](../SECURITY.md) — approved private vulnerability
  reporting guidance with no response-time commitment.
- [Yvee 1.0 release notes](release-notes-1.0-draft.md) — unapproved candidate
  notes and verified local evidence.

## Reference and examples

- [API reference](api-reference.md) — root exports, types and deprecated aliases.
- [Authentication example](../examples/README.md) — request-owned identity and
  guards.
- [Bun SSR/client demo](../test/yvee-bun/README.md) — lazy views and hydration.
- [Guard design notes](guard-design.md) — departure checks that are not in the
  current guard API.

These guides describe behavior exercised by this repository's configured Bun,
TypeScript consumer and Playwright suites. The browser matrix uses its pinned
Chromium, Firefox and WebKit targets; it does not certify every browser version,
mobile device, installed Safari release or embedded WebView. See
[accessibility and browser behavior](accessibility.md#automated-browser-targets)
for the limits of that evidence.
