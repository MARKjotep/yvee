# Yvee CLI (Bun 1.4.5)

The Yvee package includes a Bun executable. It works when the package is installed by Bun or npm, provided Bun is on PATH. This checkout does not publish a release. Use a locally packed tarball when testing unreleased changes.

~~~sh
yvee new my-app --tarball /absolute/path/to/yvee-0.2.7.tgz
cd my-app
bun install
bun run dev
~~~

Without `--tarball`, the generated app pins this CLI’s exact Yvee version from the registry. Use the tarball option for an unpublished candidate; keep that local archive available for offline reinstalls.

For an existing application, run:

~~~sh
yvee build --root /path/to/app --base /portal
yvee start /absolute/path/to/completed/generation --port 3000
~~~

The application needs a local Yvee install, a `tsconfig.json` configuring automatic JSX (`jsx: "react-jsx"`, `jsxImportSource: "yvee"`), and a `yvee.config.json`:

~~~json
{
  "browserEntry": "src/browser.tsx",
  "serverEntry": "src/server.ts",
  "basePath": "/",
  "css": "file",
  "external": { "browser": [], "server": [] }
}
~~~

The optional CLI base overrides the config. Both graphs receive the compile-time string constant `__YVEE_BASE__`. The browser graph is a split ESM build; the server graph is a separate Bun build. The returned path identifies one complete generation, not a global current pointer. Resolve `manifest.json` relative to the emitted server module rather than the working directory. Serve only exact `assets` entries. The hash in the public URL covers every artifact name and its SHA-256, so an immutable URL cannot be reused for different bytes. A failed build does not replace or invalidate older generations.

## Editor autocomplete

New apps generated with `yvee new` point their config to the schema in their
installed Yvee package. After `bun install` or `npm install`, open
`yvee.config.json` in a JSON Schema-aware editor such as VS Code for key
and value suggestions. For an existing app, add this field to the config:

~~~json
{
  "$schema": "./node_modules/yvee/tools/yvee-cli/yvee.config.schema.json"
}
~~~

Keep your existing fields. If your dependencies are hoisted, adjust the
relative path to your installed copy. The CLI does not fetch or use the
schema at runtime.

## CSS and external packages

`file` is the default. The CLI copies the original `.css` bytes to immutable
public asset URLs. An imported stylesheet returns the same mount-aware URL
in the browser and SSR builds. Link just the styles a route needs:

~~~ts
import pageCss from "./page.css";

app.head({ link: [{ rel: "stylesheet", href: pageCss }] });
~~~

In a page’s `head()`, return `{ link: [{ rel: "stylesheet", href: pageCss }] }`
instead to make the style route-owned. In file mode, CSS `@import` and
relative `url()` references are not bundled or rewritten. If a stylesheet
references other files, make those URLs resolve on the host or use bundle
mode. The manifest inventories stylesheet URLs; it does not choose which
links to add or determine a cascade order for your HTML.

Use `yvee build --css bundle` (or `yvee dev --css bundle`) to use Bun’s CSS
bundler. Set `"css": "bundle"` in `yvee.config.json` to keep that choice for the
app. A CLI flag takes precedence. In bundle mode, import CSS for its side
effects in the browser entry and use the stylesheet URLs in the build
manifest for your HTML links, rather than treating individual CSS imports as
URL strings.

Specify external package names or Bun external patterns in
`external.browser` and `external.server`. Both lists default to empty. An
external browser import needs an import map or another browser-resolvable
URL. Install server externals in the server’s runtime environment. The
CLI does not copy or install external dependencies.

## Optional static HTML export

Add a separate renderer and an explicit list of public paths:

~~~json
{
  "browserEntry": "src/browser.tsx",
  "serverEntry": "src/server.ts",
  "prerender": {
    "renderer": "src/prerender.ts",
    "origin": "https://www.example.com",
    "routes": ["/", "/about"]
  }
}
~~~

The entry must default-export a function that receives `{ url, manifest }`
and returns `{ html, status }`. For a Yvee app, use the same public route
definitions and head configuration as SSR, but don’t import or start the
module that listens for requests:

~~~ts
import { ServerYvee } from "yvee/server";
import { Home, About } from "./routes";

export default function render({ url, manifest }: {
  url: string;
  manifest: { base: string; browserEntry: string; stylesheets: string[] };
}) {
  const app = new ServerYvee({ base: manifest.base, client: manifest.browserEntry, id: "my-app" });
  app.head({ css: manifest.stylesheets });
  return app.register(Home, About).server().withStatus({ url });
}
~~~

Use the same app ID as in your browser entry. The example attaches every
manifest stylesheet; if your app has route-owned CSS, use its ordinary head
configuration instead.

~~~sh
yvee build --prerender --base /portal
~~~

The completed generation contains a `static/` directory with the listed
pages and the copied public assets. For this example it writes
`static/portal/index.html` and `static/portal/about/index.html`. Deploy
`static/` as the origin-root directory on a static host that serves directory
indexes. Keep the whole exported tree together so generated URLs work. The
route list never includes the mount prefix.

Without `--prerender`, no HTML export runs, even if you have configured it.
Explicit concrete paths only: no route patterns, queries, fragments, or
automatic route discovery. The build fails if a renderer returns anything
other than status `200` with HTML, leaving prior generations intact. The
renderer runs in a separate Bun process with no request credentials supplied;
only list pages you intend to make public. The usual `yvee start` still runs
your SSR host and does not switch to serving static HTML.

The development command watches the app, rebuilds, validates the new generation, and restarts the child server. A failed build leaves the previous process in place. If a replacement exits within a 400 ms startup window, dev restarts the last good generation; an initial immediate exit fails the command. Restarting on the same port is not zero-downtime, and surviving the window does not prove a custom host is ready. There is no HMR, automatic browser refresh, TLS setup, or public deployment. The starter listens on loopback. When launching an exact generation from elsewhere, use an absolute path; use `--root <app>` only if the host expects that application working directory. Without an explicit generation, start picks the most recently modified completed generation in the app; specify a path for deterministic releases and rollback. Start verifies the canonical mount, exact in-mount URL keys, asset records, file paths and their digests before executing the server. Stable aliases such as `/portal/sw.js` are allowed **inside** their mount with explicit `immutable: false`; a canonical asset key cannot carry a query or a fragment. Give it only trusted generations: the server entry is executable application code.

The original repository entrypoint `bun tools/yvee-cli/cli.ts build …` remains available.

The fixture shows SSR status and signal forwarding, hydrated interaction, an on-demand route chunk and a linked stylesheet. The CSS fixture also exercises explicit stylesheet URLs in SSR and browser navigation. Explicit workers, Xessa prebuilds, and compatibility with other apps are separate concerns.

To test with an exact locally built tarball:

~~~sh
YVEE_TARBALL_SHA256=<sha256> bun tools/yvee-cli/acceptance.ts /path/to/yvee-0.2.7.tgz
~~~

This installs the tarball offline in a disposable Bun app and starts each emitted server from outside the app directory. It checks both mounts, server and client behavior, byte reproducibility, asset boundaries, path validation and failed-build isolation. Chromium is the default. With the browsers installed, set `YVEE_CLI_BROWSERS=chromium,firefox,webkit` to run all three. Keep the isolated output with `YVEE_CLI_KEEP_FIXTURE=1`.

To verify the installed binary and generated starter with both npm and Bun, run `bun tools/yvee-cli/packaged-acceptance.ts <tarball>` with Bun, npm and Node on PATH. The default runs all three browser engines.

### Mirrored output for an existing HTTP host

Set this in the app's `yvee.config.json` and run `yvee build`:

```json
{"outputMode":"mirrored-universal","sourceRoot":"src","browserEntry":"src/index.tsx","publicOut":"client","basePath":"/portal","css":"file"}
```

The default remains the split browser/server build. In mirrored mode the source-root index must export the environment-safe result of `app.render()`. Your HTTP host imports `client/index.js` and calls its default export's `withStatus({url,signal})`. Use the same public module as your browser entry. Build CSSX before Yvee. Imported CSS files below the source root are copied unchanged; for example a page can link its imported CSS URL from its head, and only that route gets the link. CSS imports yield mount-qualified URLs, even when rendering under Bun. Relative URLs embedded in CSS are not rewritten: supply their targets separately or use absolute public URLs.

#### Linked dependencies in mirrored builds

The CLI checks each file’s real path. App code must stay under `sourceRoot` and installed packages must resolve inside the app’s own `node_modules`. A workspace link, a hoisted package or a symlink for the whole `node_modules` directory can point outside both roots. If the CLI reports `Universal import outside sourceRoot`, check the resolved file in the error. Install the dependency physically in the app’s `node_modules`, for example from a packed tarball. A failed build leaves the previous output in place.

For local Yvee development, link `node_modules/yvee` directly to the built Yvee checkout and run `bun ./node_modules/yvee/tools/yvee-cli/cli.ts build` from the app. The exception covers only JavaScript in that CLI package’s real `dist` directory. Other linked packages still follow the usual path checks.

`sourceRoot` and `publicOut` default to `src` and `client`. The CLI atomically switches one output symlink after compiling and checking the renderer; it refuses an unmanaged destination. Each generation's private sibling `manifest.json` lists public URLs, digests, and cacheability. Serve only its listed assets. Revalidate stable index and CSS URLs; only content-hashed chunks should use immutable caching. Successful activation prunes the previous managed generation. Failed builds preserve the last working tree. For zero-downtime rollouts, retain old hashed assets separately for already-open tabs, and reload the SSR module in your host after activation. A build lock prevents competing publications; an interrupted build may require manually removing the empty lock after confirming no process holds it. Host authorization, SSR responses, and routing remain the host's responsibility. This mode supports browser externals (which the host and browser must resolve); separate server entries, server externals, bundled CSS, prerender, and Yvee's built-in start/dev host are not supported.

#### Optional: clear a real client directory and keep selected files

In mirrored mode, adding `clientCleanup` opts into direct directory output
instead of the default symlink. For example:

```json
{
  "outputMode": "mirrored-universal",
  "browserEntry": "src/index.tsx",
  "clientCleanup": {
    "keepExact": ["CNAME", "robots.txt"],
    "keepSuffix": [".html"]
  }
}
```

Use the exact spelling of the output directory. The CLI rejects the project
root, paths overlapping the source tree, and any `server` or `node_modules`
segment regardless of case.

Use this only on a dedicated public output directory: every existing file
that does not match is discarded on a successful build. Matchers are
case-sensitive literal basenames or endings at any depth, without globs.
An empty object keeps nothing. Unlike Oven, hidden files and HTML are not
implicitly retained. Files selected for retention must be normal public
assets: private files are rejected, and symlinks and special files are not
followed. If a retained file would overwrite a generated asset, Yvee refuses
the build and leaves the old output in place.

Yvee can switch an existing managed output symlink to this mode. It stages and
checks output first, then swaps the real directory and restores the previous
one if the swap fails. Real-directory swaps can have a short gap, so leave the
option out if your server needs the default atomic symlink switch. To switch
back, move the real output directory aside before removing the option.
The manifest is `.yvee/mirrored/direct/client.json` by default, or uses the
URL-encoded `publicOut` path as its filename stem. In this manifest each
`file` is relative to the real output directory.
