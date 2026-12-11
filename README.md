# Yvee

Yvee is a TypeScript UI framework with reactive state, a TSX renderer,
client-side routing and guards, server-side rendering, and browser storage
and network helpers. The framework ships as a dependency-free package.
The jQuery-style browser helpers ship separately as [`@yvee/qt`](packages/qt/README.md).

## Install

```sh
bun add yvee
```

For local development with Bun, link this repository into a consuming project:

```sh
# In the Yvee repository
bun link

# In the consuming project
bun link yvee
```

After changing Yvee source, rebuild the package so consumers that import the
build see the new code and declarations. Restart the consumer's dev server when
its bundler caches linked dependencies.

The package exposes its root entry and the JSX runtime subpaths through the
`exports` map: `yvee`, `yvee/jsx-runtime` and `yvee/jsx-dev-runtime`. Source
folders are not stable package subpaths.

## Bun application CLI

For an existing HTTP host such as Rossa, set `"outputMode":"mirrored-universal"` and `"browserEntry":"src/index.tsx"` in `yvee.config.json`. Run `yvee build`: the host imports the same `client/index.js` the browser loads, and page CSS keeps its source-relative position. The default remains the split browser/server build. See [mirrored output and host responsibilities](https://github.com/MARKjotep/yvee/blob/main/tools/yvee-cli/README.md#mirrored-output-for-an-existing-http-host).

The Yvee package includes a Bun 1.4.5 CLI in builds that ship the `yvee`
binary. For a local candidate, install its tarball into a disposable checkout
instead of relying on a registry version:

```sh
bun add /absolute/path/to/yvee-candidate.tgz
./node_modules/.bin/yvee new my-app --tarball /absolute/path/to/yvee-candidate.tgz
cd my-app
bun install
bun run build --base /portal
bun run start
```

`yvee new` creates a minimal SSR app without overwriting existing files.
`yvee build` writes a completed generation and prints its path; pass that exact
path to `yvee start` for repeatable launch or rollback. `yvee dev` rebuilds and
restarts on source changes; it does not provide HMR. Starter servers are local,
and the CLI does not deploy or provision a host.
CSS is emitted as separate files by default. Use `--css bundle` for Bun’s CSS
bundler. Set `css`, `external.browser`, and `external.server` in
`yvee.config.json` to configure an app’s build.
Use `--prerender` with a configured renderer, origin, and public route list
to export static HTML and matching assets separately from the SSR host.

## TypeScript and TSX setup

Yvee uses the automatic JSX runtime, so `.tsx` files need **no import** for
JSX. Add a `.tsx` extension and point TypeScript (and Bun 1.4+) at Yvee:

```json
{
  "compilerOptions": {
    "jsx": "react-jsx",
    "jsxImportSource": "yvee",
    "moduleResolution": "bundler",
    "module": "esnext",
    "target": "esnext",
    "strict": true
  }
}
```

Bun 1.4+ is recommended because its transpiler and `Bun.build` honor the same
`jsx` settings. Oven users can forward them explicitly with the optional
`jsx` and `tsconfig` build options.

### JSX runtime exports

`yvee/jsx-runtime` exports `jsx`, `jsxs` and `Fragment`;
`yvee/jsx-dev-runtime` exports `jsxDEV` and `Fragment`. TypeScript and Bun
select the right module from `jsxImportSource` and the build mode, so you never
import these by hand. The component contract is unchanged: components receive
`(props, ...children)`, children are never on `props`, and a `key` passed in
JSX stays in the attribute object (classic parity).

Classic JSX factories remain supported for existing code. To keep using them,
set `"jsx": "react"`, `"jsxFactory": "dom"` and
`"jsxFragmentFactory": "frag"`, then import `dom`/`frag` from `"yvee"` in TSX
modules:

```json
{
  "compilerOptions": {
    "jsx": "react",
    "jsxFactory": "dom",
    "jsxFragmentFactory": "frag"
  }
}
```

A consuming bundler must compile TypeScript/TSX and include Yvee's browser code
in its client bundle. The Bun CLI is optional; Yvee does not ship a general-purpose bundler plugin.

## Quick start

Pages are classes decorated with a route path. Register them on an app and
mount it into an element that already exists in the host HTML:

```tsx
import { Page, Yvee, route } from "yvee";

@route("/")
class HomePage extends Page {
  override head() {
    return { title: "Home" };
  }

  override body() {
    return <main><h1>Hello from Yvee</h1><a href="/about">About</a></main>;
  }
}

@route("/about")
class AboutPage extends Page {
  override body() {
    return <main><h1>About</h1><a href="/">Home</a></main>;
  }
}

const app = new Yvee({ id: "app-root", history: true });
app.register(HomePage, AboutPage);
app.Main((content) => <div class="app-shell">{content}</div>);

// The host HTML must contain this element. Keep the returned cleanup if needed.
const unmount = await app.render({ id: "app-root" });
```

State values can be read directly by DOM children and supported attributes:

```tsx
import { State } from "yvee";

const count = State(0);
const button = (
  <button on={{ click: () => count.value++ }}>Clicks: {count}</button>
);
```

By default the app references a module script at `./index.js` relative to its
base. Set `client` to a directory or explicit JavaScript file to change it:

```ts
new Yvee({ base: "/my-project/", client: "/my-project/client.js" });
```

## Component authoring

A Yvee component is a function called by the renderer. Attributes are its first
argument; **JSX children are rest arguments**:

```tsx
import type { DOMContext } from "yvee";

function Card(props: { title: string }, ...children: DOMContext[]) {
  return (
    <article class="card">
      <h2>{props.title}</h2>
      {children}
    </article>
  );
}

const view = (
  <Card title="Hello">
    <p>Body</p>
  </Card>
);
```

> **Children are not on `props`.** Because the renderer forwards JSX children
> only as rest arguments, `props.children` is always `undefined`, and rendering
> it silently drops the children. Type the props parameter as your own props
> object and render the `...children` rest parameter instead. (`DOMComponent`
> and `DOMComponentProps` describe this shape for typed components.)

Components may be async; the renderer awaits them during SSR and navigation.
Optional attributes accept an explicit `undefined` (`disabled={props.disabled}`,
`on={props.on}`) and are omitted from the markup, so a conditionally-present
value can be forwarded without normalizing it first.

## Documentation

Start with the [documentation index](https://github.com/MARKjotep/yvee/blob/main/docs/index.md) for a task-based guide map.

| Guide | What it covers |
| --- | --- |
| [Features](https://github.com/MARKjotep/yvee/blob/main/docs/features.md) | At-a-glance map of Yvee capabilities, experimental additions and detailed guides. |
| [Getting started](https://github.com/MARKjotep/yvee/blob/main/docs/getting-started.md) | Install, TSX setup, package structure and the smallest routed app. |
| [State](https://github.com/MARKjotep/yvee/blob/main/docs/state.md) | `State`, `RecState`, `SetState`, `Derived`, batching, hooks and resource ownership. |
| [Scopes](https://github.com/MARKjotep/yvee/blob/main/docs/scopes.md) | Shared application objects, `Field` injection and request-owned containers. |
| [Routing](https://github.com/MARKjotep/yvee/blob/main/docs/routing.md) | Pages, route parameters, guards, error pages and SPA focus. |
| [Rendering](https://github.com/MARKjotep/yvee/blob/main/docs/rendering.md) | TSX and DOM, `$` helpers, document head, SSR, static HTML export, trust and CSP. |
| [Data](https://github.com/MARKjotep/yvee/blob/main/docs/data.md) | Browser storage, IndexedDB, validated JSON requests, WebSockets and event streams. |
| [API reference](https://github.com/MARKjotep/yvee/blob/main/docs/api-reference.md) | Every public export, signatures and deprecation notes. |
| [Accessibility and browser behavior](https://github.com/MARKjotep/yvee/blob/main/docs/accessibility.md) | Native forms and controls, keyboard behavior, automated evidence and untested platforms. |
| [Assets and deployment](https://github.com/MARKjotep/yvee/blob/main/docs/assets.md) | CSS ownership, nested bases, emitted chunks, MIME types and asset failure recovery. |
| [Build and migration notes](https://github.com/MARKjotep/yvee/blob/main/docs/build-and-migration.md) | Package build boundary, consumer builder choices, emitted CSS, compatibility and deferred `$` extraction. |
| [Component library packaging](https://github.com/MARKjotep/yvee/blob/main/docs/component-libraries.md) | ESM/types, Yvee peer dependencies, CSS exports and runtime identity. |

Additional design and example material:

- [Guard design notes](https://github.com/MARKjotep/yvee/blob/main/docs/guard-design.md) — proposed departure/leave guards
  and the boundary of the current guard API.
- [Authentication example](https://github.com/MARKjotep/yvee/blob/main/examples/README.md) — request-owned identity with
  `requireGuard`.
- [Bun SSR/client demo](https://github.com/MARKjotep/yvee/blob/main/examples/yvee-bun/README.md) — a runnable app with lazy
  views, hydration and reactive head content.
- [IndexedDB guide](https://github.com/MARKjotep/yvee/blob/main/src/core/indexeddb/README.md) — schema, upgrade and cleanup
  details.

## License

MIT. See [LICENSE](LICENSE).
