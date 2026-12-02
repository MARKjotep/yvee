# Support policy

**Current release target:** `0.2.0` is not published. The evidence below is
primarily from the `0.1.7` package and repository fixtures; do not interpret it
as a complete 0.2.0 release-candidate or hosted support matrix. The 1.0
compatibility section is retained as future planning material.

**Status:** Approved policy. This records tested targets and current
compatibility boundaries; it does not guarantee compatibility with untested
environments or establish a long-term maintenance commitment.

## What is currently checked

The matrix below records the latest local Playwright browser builds and the
CI build/test toolchain separately. Hosted CI targets GitHub Actions `ubuntu-latest`,
installs lockfile dependencies, runs unit, type, asset, package and packed
consumer checks, then runs Playwright's configured browser projects. Hosted run
[46588628545](https://github.com/MARKjotep/yvee/actions/runs/46588628545)
passed for candidate commit `ad0a5629755691d68a3b563d1135dd121f3d4ec3`;
that result applies to that commit, and future changes need their own run.

| Area | Recorded target | Scope of the evidence |
| --- | --- | --- |
| Playwright browser target | Playwright `1.65.1` Chromium `159.0.8154.6` | Automated test target only; CI installs the browser build selected by the lockfile's Playwright version. |
| Playwright browser target | Playwright `1.65.1` Firefox `159.0` | Automated test target only; CI installs the browser build selected by the lockfile's Playwright version. |
| Playwright browser target | Playwright `1.65.1` WebKit `27.2` | Automated WebKit test target only; it does not establish installed Safari or iOS support. |
| CI build/test runtime | Node.js `24.22.1` on `ubuntu-latest` | CI build and test runtime; the package declares no Node.js engine range. |
| CI build/test runtime | Bun `1.4.5` | CI build and test runtime; not a declared consumer-runtime requirement. |
| TypeScript check | TypeScript `5.9.3` | Pinned compiler used for strict consumer and packed-package checks; no public TypeScript compatibility range is declared. |

These versions record current evidence, not an ongoing promise to support every
release of the browsers or tools. See
[browser interaction and accessibility evidence](accessibility.md) for test
coverage and manual-check limits.

## Build-tool and package-path evidence

This matrix describes the paths exercised by the repository checks. Package
manager coverage is not evidence that a package manager's bundler, or another
consumer bundler, works with Yvee.

| Area | Evidence-backed path | What the evidence establishes | Not established |
| --- | --- | --- | --- |
| Repository build | Bun `1.4.5` with the repository's Bun/Oven build (`bun run build`) | The configured project build and its emitted package entries use this toolchain. | Compatibility with other framework build tools or arbitrary bundler configurations. |
| Package installation and types | `yvee@0.1.7` tarball installed into clean npm and Bun consumers; TypeScript `5.9.3`, NodeNext and Bundler resolution | Packed root, browser/server and JSX paths, positive/negative TSX fixtures, Node runtime identity and Bun SSR were checked. [T343](../.ai/reports/T343.md) | A multi-version npm/Bun/TypeScript matrix or another package version. |
| Consumer bundling | Bun bundler against the packed `yvee@0.1.7` browser app | The installed browser entry and JSX runtime rendered, updated state and navigated in the packed-app fixture. [T378](../.ai/reports/T378.md) | npm's bundler, Vite, Webpack, esbuild as a consumer tool, or other bundlers. |
| Platform build graphs | Bun source and packed npm/Bun graph checks | Browser graphs included browser mount and excluded server rendering; server graphs included SSR and excluded browser mount/navigation. [T374](../.ai/reports/T374.md) | Arbitrary bundlers, user CSS pipelines, or a general tree-shaking guarantee. |
| Browser execution | Chromium `159.0.8154.6`, Firefox `159.0`, and Playwright WebKit `27.2` against the packed-app fixture | Initial route, state update and navigation completed without page errors in the tested fixture. [T378](../.ai/reports/T378.md) | Installed Safari, mobile browsers, WebViews, other browser versions, or certification. |

## Feature evidence map

These rows identify tested package paths and behaviors. They are not stable,
experimental, or support-tier classifications; the API classification and
stability policy remain an owner decision tracked under Y14-04.

| Package path or behavior | Evidence | Boundary |
| --- | --- | --- |
| Root and JSX runtime imports | Packed npm/Bun consumers resolve the package entries and compile automatic/classic JSX fixtures. [T343](../.ai/reports/T343.md) | Evidence applies to the tested `0.1.7` tarball and toolchain. |
| `yvee/browser` | Packed browser fixture resolves installed exports and exercises initial render, state update and route navigation in three Playwright engines. [T378](../.ai/reports/T378.md) | Does not establish arbitrary consumer bundler or browser-version compatibility. |
| `yvee/server` and SSR | Packed consumer checks runtime entry identity and SSR; platform graph checks include SSR in server output. [T343](../.ai/reports/T343.md), [T374](../.ai/reports/T374.md) | Does not imply availability of browser globals during server execution. |
| Platform separation and unused-code removal | Bun source and packed graph checks verify inclusion/exclusion of the browser and server app paths. [T374](../.ai/reports/T374.md) | Findings are limited to the checked Bun graphs and package paths. |

## Representative application bundle measurements

The following numbers come from the Yvee `test/yvee-bun` representative demo
in the source checkout, measured with Bun `1.4.5` using a minified browser ESM
split build and Bun's output metadata. The repository manifest identifies this
checkout as `yvee@0.1.7`; these are application-graph measurements, not the
packed library's own size or a consumer's final deployed bundle. Raw sizes are
bytes. Gzip uses level 9 over concatenated files within each category; CSS is
measured directly because the fixture links stylesheets by URL rather than
importing them into the build graph. [T357](../.ai/reports/T357.md),
[independent root rerun](../.ai/reports/T364.md).

| Output category | Raw bytes | Gzip bytes | Measurement scope |
| --- | ---: | ---: | --- |
| Static runtime and required bootstrap JS | 108,037 | 34,989 | Entry plus statically reachable JS for the representative demo. |
| Required shared bootstrap CSS | 2,110 | 918 | Shared stylesheet required by the fixture at bootstrap. |
| All explicitly declared demo CSS | 16,316 | 3,780 | Shared and route stylesheet files listed by fixture declarations. |
| `/` route JS chunks | 424 | 287 | Dynamically associated route/view chunk group. |
| `/features` route JS chunks | 856 | 478 | Dynamically associated route/view chunk group. |
| `/studio` route JS chunks | 2,415 | 1,044 | Dynamically associated route/view chunk group. |
| `/metadata` route JS chunks | 3,161 | 1,079 | Dynamically associated route/view chunk group. |
| `/async-dom` route JS chunks | 597 | 352 | Dynamically associated route/view chunk group. |
| `/dashboard` route JS chunks | 16,107 | 4,572 | Dynamically associated route/view chunk group. |
| `/tasks` route JS chunks | 1,003 | 553 | Dynamically associated route/view chunk group. |

Route chunk attribution follows the fixture's route/view source inputs. CSS
association follows explicit stylesheet URLs; the measurement does not render
every route to discover conditional head output. The source fixture had no
bundled package dependencies and does not represent a packed consumer or hosted
deployment. These measurements are descriptive; no size budget is set.

The package does not declare a Node.js engine range. Its current CI Node and
Bun versions and the locally exercised consumer paths are useful reproduction
targets, but they do not define the complete set of compatible runtimes. Older
runtime versions have not been established as supported by this policy.

## Platforms outside the Yvee 1.0 support scope

Mobile browsers, including Safari on iOS and Android browsers, and embedded
WebViews are outside the declared Yvee 1.0 support scope. The project has no
physical mobile-device or embedded-WebView test target, and no device-level
touch, orientation, virtual-keyboard, background/resume, or mobile
back-navigation behavior is claimed. Playwright's WebKit project covers only
its configured WebKit build; it does not establish support for installed
Safari, iOS, Android, or embedded WebViews. Consult the
[accessibility guide](accessibility.md) for manual-check coverage and limits.

No browser, runtime, operating-system, or accessibility certification is
claimed. Yvee does not promise compatibility beyond the environments and
package paths named by current evidence.

## Platform APIs and compatibility behavior

The TypeScript configuration targets `ESNext` for both `target` and `module`,
with `ESNext` and `DOM` type libraries, and is configured not to emit JavaScript.
The package build bundles its entries with Bun/Oven; the repository does not
configure a legacy output target or ship a dedicated legacy polyfill bundle.
Consumers targeting older engines must choose a compatible transform and load
any required polyfills before application code, then validate that the supplied
implementations preserve the required semantics. No additional browser-version
range is implied beyond the tested targets above.

| Environment | APIs and assumptions | Boundary |
| --- | --- | --- |
| Browser DOM and rendering | `document`, DOM elements and events, `CSS.escape`, `requestAnimationFrame`, and window scrolling are used by client rendering, selectors, and route scrolling. `EventTarget` and `CustomEvent` underpin state and reference notifications; `structuredClone` is used for state copies. | These APIs are required when the corresponding browser rendering and state paths run. They are not server-rendering APIs. |
| Browser navigation and network | `URL` and the History API (`pushState`, `replaceState`, `back`, and `forward`) support URL handling and client navigation. Request helpers use Fetch types and primitives (`fetch`, `Request`, `Response`, `Headers`, `AbortController`/`AbortSignal`). | Fetch transport can be injected into request helpers. Browser navigation requires a window with History support when that client runtime is used. |
| Optional or environment-specific browser facilities | IndexedDB defaults to `globalThis.indexedDB`, with an `IDBFactory` injection option. Web Storage (`localStorage` and `sessionStorage`) is accessed only on browser paths; reading storage or using it can fail due to browser policy or quota. Route scrolling consults `matchMedia` for reduced-motion preference. | IndexedDB and the request transport can be supplied by the caller where needed. Storage availability is not guaranteed, and storage errors may propagate. `matchMedia` is a browser preference API, not a server requirement. |
| Server rendering | The server entry is separate from the browser entry. Shared URL and standard JavaScript APIs may be used by server code, while browser globals such as `window`, `document`, History, Web Storage, and animation frames belong to browser execution paths. | Do not invoke browser-only APIs during server execution. Server entry use does not establish support for browser globals or a browser DOM shim. |

No observer API (`IntersectionObserver`, `ResizeObserver`, or
`MutationObserver`) use is established by the audited source paths, so none is
listed as a framework requirement. The source paths also do not establish an
offline detection or service-worker policy; IndexedDB support alone does not
promise offline operation. Optional APIs and environment-specific paths should
be feature-detected or injected by consumers as appropriate.

## 1.0 package and API compatibility

For Yvee 1.0, the supported package boundary is the `yvee` root and its
`yvee/jsx-runtime` and `yvee/jsx-dev-runtime` subpaths. Internal source paths
are not public API. Existing compatibility aliases, including `QState` and
`eventStream`, remain available in 1.0; no removal dates are set. No breaking
API cleanup is planned for the 1.0 release. The `$` helper remains part of
Yvee's current root export; extraction to `@yvee/x` is deferred and is not part
of 1.0. This records the approved 1.0 scope and does not set a general semver
policy or schedule future removals.

## Reporting issues

For security concerns, follow the private contact options in the repository's
[security policy](../SECURITY.md). Use the [public issue tracker](https://github.com/MARKjotep/yvee/issues)
for non-sensitive bugs. Include the Yvee version and relevant runtime, browser,
and operating-system versions when reporting a reproduction.
