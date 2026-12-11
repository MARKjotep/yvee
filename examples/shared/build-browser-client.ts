import { join, resolve } from "node:path";
import { buildBrowserGraph } from "../../tools/yvee-cli/browser-build";

const sourceRoot = resolve(import.meta.dir, "../../src");
const sourceEntries: Record<string, string> = {
  yvee: "index.ts",
  "yvee/browser": "browser.ts",
  "yvee/server": "server.ts",
  "yvee/worker": "worker.ts",
  "yvee/service-worker": "service-worker.ts",
  "yvee/jsx-runtime": "yvee/jsx-runtime.ts",
  "yvee/jsx-dev-runtime": "yvee/jsx-runtime.ts",
};

/** Preserve the source examples' Rossa rendering and public file URL contract. */
export async function buildBrowserClient(options: {
  appDirectory: string;
  out: string;
  entryName: string;
  define: Record<string, string>;
  minify?: { identifiers?: boolean; whitespace?: boolean; syntax?: boolean };
  development?: boolean;
}) {
  return buildBrowserGraph({
    entrypoints: [join(options.appDirectory, "index.tsx")],
    outdir: options.out,
    minify: options.minify ?? true,
    jsx: {
      runtime: "automatic",
      importSource: "yvee",
      ...(options.development === undefined ? {} : { development: options.development }),
    },
    naming: {
      entry: options.entryName,
      chunk: "[dir]/[name]-[hash].[ext]",
      asset: "[dir]/[name].[ext]",
    },
    loader: { ".css": "file" },
    define: Object.fromEntries(Object.entries(options.define).map(([key, value]) => [key, JSON.stringify(value)])),
    plugins: [{
      name: "yvee-example-source-entry",
      setup(build) {
        build.onResolve({ filter: /^yvee(?:\/.*)?$/ }, ({ path }) => {
          const entry = sourceEntries[path];
          return entry === undefined ? undefined : { path: join(sourceRoot, entry) };
        });
      },
    }],
  });
}
