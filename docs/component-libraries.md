# Publishing Yvee component libraries

Build component packages as ESM and keep `yvee` as a peer dependency. A component package should use the same Yvee runtime as its host application: duplicate copies can make class identity checks such as `value instanceof Stateful` fail and split runtime ownership. Configure your package manager to deduplicate the peer; this guide does not promise that separate runtime copies interoperate.

## Package setup

Declare the Yvee versions your library supports as a peer dependency, and add Yvee as a development dependency so local builds and type checks can resolve it. In a monorepo, use the workspace protocol supported by your package manager; for a local checkout, use its local-file dependency syntax. Keep the development dependency aligned with the peer range.

```json
{
  "type": "module",
  "files": ["dist", "style.css"],
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.js"
    },
    "./style.css": "./style.css"
  },
  "sideEffects": ["**/*.css"],
  "peerDependencies": {
    "yvee": "^0.1.7"
  },
  "devDependencies": {
    "yvee": "workspace:*",
    "typescript": "^5.9.0"
  }
}
```

The version above reflects the Yvee package version at the time this guide was written. Set the peer range to the releases your library actually supports. If your package manager does not use `workspace:*`, use its equivalent local development dependency. Publish generated declarations alongside ESM output; consumers should not need your source tree or build tool to use the package.

## Build and exports

Generate JavaScript and declarations from the same public entry point, and mark `yvee` external in the bundler so it remains a package import in emitted code. For example, with Bun's build API:

```js
const result = await Bun.build({
  entrypoints: ["./src/index.ts"],
  outdir: "./dist",
  target: "browser",
  format: "esm",
  external: ["yvee"],
});

if (!result.success) throw new Error("Component library build failed");
```

Run TypeScript declaration generation separately, for example with `tsc --emitDeclarationOnly`, and point the `types` export at the emitted entry declaration. Yvee publishes ESM/type entry pairs for `yvee`, `yvee/browser`, `yvee/server`, and its JSX runtime subpaths; choose the entry that matches the component's environment. A TSX component package should configure its JSX transform to use `yvee` and preserve the runtime import as an external peer.

Export CSS through a documented package subpath such as `./style.css`. Keep CSS in the published `files` list and preserve it as a side effect (`sideEffects: ["**/*.css"]`) so consumer tree-shaking does not remove imported styles. Consumers can then import the explicit stylesheet subpath from the component package. This is the component package's CSS export; it is separate from Yvee's JavaScript exports.

## Runtime and lifecycle evidence

Install a single resolved Yvee peer in the consuming application and verify the packed output imports that peer instead of embedding Yvee. Keep each mounted application or widget under its own owner and dispose it through the returned disposer. Existing browser evidence covers nested application navigation, stale mount-disposer protection and external widget sibling ownership in [T130](../.ai/reports/T130.md); the mount-disposer correction and lifecycle/storage browser reruns are recorded in [T009-C1](../.ai/reports/T009-C1.md). These reports verify Yvee lifecycle behavior; they are not claims that duplicate runtime copies interoperate.
