# Cross-framework authoring comparison

This guide compares how five frameworks express the same small application tasks: a reactive counter, a book list whose records have stable IDs, a required form with runtime response validation, a guarded route, and server-rendered initial HTML. The examples describe authoring APIs and responsibility boundaries. They do not rank frameworks or make performance, accessibility, security, or production-readiness claims.

Yvee's reference is [`reference-examples.test.tsx`](../../test/yvee/reference-examples.test.tsx). The source-level sketches are [React, Preact and Solid](authoring-react-preact-solid.md) and [Vue and Svelte](authoring-vue-svelte.md). The common observed behavior and verification limits are in the [runtime contract](AUTHORING-RUNTIME-CONTRACT.md).

## Local executable fixtures

The repository includes isolated apps using development-only framework, router and rendering packages. These packages are not Yvee runtime dependencies. The exact locally resolved versions are shown here; declared ranges are in [`package.json`](../../package.json) and resolutions are in [`bun.lock`](../../bun.lock).

| Framework | Local fixture | Verify command | Pinned versions | State/list model | Route and server-rendering responsibility |
| --- | --- | --- | --- | --- | --- |
| React | [`runtime/react`](runtime/react/) | `bun run --cwd=benchmarks/framework-comparison/runtime/react verify` | React/DOM `19.3.1`; React Router `8.5.3` | Component `useState`; rows keyed by `book.id` | React Router handles browser navigation; the fixture request host returns 302 before rendering a denied request and otherwise renders React DOM markup. |
| Preact | [`runtime/preact`](runtime/preact/) | `bun run --cwd=benchmarks/framework-comparison/runtime/preact verify` | Preact `11.2.0`; `preact-iso` `2.12.2`; `preact-render-to-string` `6.8.3` | Component `useState`; rows keyed by `book.id` | `preact-iso` handles browser navigation; the fixture host returns 302 before denied SSR and `preact-render-to-string` renders allowed markup. |
| Solid | [`runtime/solid`](runtime/solid/) | `bun run --cwd=benchmarks/framework-comparison/runtime/solid verify` | Solid `2.0.4`; Solid Router `2.0.1` | `createSignal`; `<For>` tracks item identity as the array changes | Router 2 `createRouter` handles browser navigation; the fixture host returns 302 before denied SSR and `@solidjs/web` renders allowed markup. |
| Vue | [`runtime/vue`](runtime/vue/) | `bun run --cwd=benchmarks/framework-comparison/runtime/vue verify` | Vue `3.5.46`; Vue Router `5.6.1` | `ref` state; `v-for` rows keyed by `book.id` | Vue Router handles client navigation; the request fixture renders Vue SSR and owns the HTTP response. |
| Svelte 5 / SvelteKit | [`runtime/svelte`](runtime/svelte/) | `bun run --cwd=benchmarks/framework-comparison/runtime/svelte verify` | Svelte `5.59.2`; SvelteKit `3.4.1` | `$state`; keyed `{#each}` rows | SvelteKit server `load` handles the route and HTTP status, with SSR on by default. |

Each `verify` command starts its local server, checks server-rendered output, then drives the app in Playwright Chromium `159.0.8154.6`. It checks a valid and malformed API response, native required-field validation, counter interaction, and the guarded route. Root acceptance used Bun `1.4.5`; both submatrices passed their worker runs and root reruns ([T662](../../.ai/archive/yvee-0.2.0-roadmap/reports/T662.md) and [T663](../../.ai/archive/yvee-0.2.0-roadmap/reports/T663.md)). Run the commands from the repository root; each fixture's `package.json`, `verify.ts`, and source files show its setup.

The denied-route outcome is “protected book content is not rendered,” while exact navigation and HTTP behavior belongs to each router/server integration. React, Preact and Solid Router redirect denied browser navigation to `/login`; their fixture hosts return HTTP 302 before rendering a denied direct request. Vue Router redirects client navigation, while its host returns HTTP 403 for direct denied SSR. SvelteKit displays its route error view in the browser and returns HTTP 403 for denied SSR. These status differences are deliberate fixture choices, not router defaults. Client route guards are not authorization for APIs or mutations; trusted server code must enforce access separately. The examples intentionally avoid implying identical hydration, adapter, or security semantics.

## Comparison boundary

This authoring comparison is separate from the [production list benchmark](README.md#production-framework-comparison-fixtures). The benchmark measures a narrow keyed/unkeyed list workload with bundles and browser timing; these fixtures check representative authoring and rendered behavior. Neither evidence set is a general framework ranking, and results from one must not be used to make claims about the other.
