import { Oven } from "@xyrah/oven";
import { resolve } from "node:path";

/** Build a Yvee example's browser entry using Oven's define value contract. */
export async function buildBrowserClient(options: {
  appDirectory: string;
  out: string;
  entryName: string;
  define: Record<string, string>;
  minify?: { identifiers?: boolean; whitespace?: boolean; syntax?: boolean };
  development?: boolean;
}) {
  return new Oven({
    dir: options.appDirectory,
    files: ["index.tsx"],
    out: options.out,
    target: "browser",
    split: true,
    ...(options.minify === undefined ? {} : { minify: options.minify }),
    jsx: {
      runtime: "automatic",
      importSource: "yvee",
      ...(options.development === undefined
        ? {}
        : { development: options.development }),
    },
    naming: { entry: options.entryName },
    build: { format: "esm" },
    define: options.define,
    plugins: [
      {
        name: "yvee-example-source-entry",
        setup(build) {
          build.onResolve({ filter: /^yvee(?:\/.*)?$/ }, ({ path }) => ({
            path:
              path === "yvee"
                ? resolve(options.appDirectory, "../../src/index.ts")
                : resolve(options.appDirectory, "../../src/yvee/jsx-runtime.ts"),
          }));
        },
      },
    ],
  }).buildResult();
}
