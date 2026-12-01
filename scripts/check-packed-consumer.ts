import { spawnSync } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dir, "..");
const scratch = await mkdtemp(join(tmpdir(), "yvee-packed-consumer-"));
const build = join(scratch, "build");
const packDir = join(scratch, "pack");
const npmConsumer = join(scratch, "npm-consumer");
const bunConsumer = join(scratch, "bun-consumer");
const npmCache = join(scratch, "npm-cache");
const bunCache = join(scratch, "bun-cache");

function run(command: string, args: string[], cwd: string, env?: NodeJS.ProcessEnv): string {
  const result = spawnSync(command, args, { cwd, encoding: "utf8", env });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")} failed with status ${result.status}`);
  }
  return result.stdout;
}

async function json(path: string, value: unknown): Promise<void> {
  await writeFile(path, `${JSON.stringify(value, null, 2)}\n`);
}

try {
  await Promise.all([mkdir(build), mkdir(packDir), mkdir(npmConsumer), mkdir(bunConsumer), mkdir(npmCache), mkdir(bunCache)]);

  // The builder only needs these inputs. Building in this copy keeps dist/ out
  // of the tracked workspace and the node_modules link provides installed tools.
  for (const path of [
    "package.json", "builder.ts", "tsconfig.json", "tsconfig.build.json",
    "src", "types", "README.md", "LICENSE", ".npmignore",
  ]) {
    await cp(join(root, path), join(build, path), { recursive: true });
  }
  await symlink(join(root, "node_modules"), join(build, "node_modules"), "dir");
  run("bun", ["run", "build"], build);

  const dryRun = JSON.parse(run("npm", ["pack", "--dry-run", "--ignore-scripts", "--json", "--cache", npmCache], build)) as {
    files: Array<{ path: string }>;
  }[];
  const paths = dryRun[0]?.files.map((file) => file.path).sort() ?? [];
  const expectedPaths = [
    "LICENSE", "README.md", "dist/assets.d.ts", "dist/index-k6eg1j41.js",
    "dist/index.d.ts", "dist/index.js", "dist/jsx-runtime.js", "package.json",
  ].sort();
  if (JSON.stringify(paths) !== JSON.stringify(expectedPaths)) {
    throw new Error(`Unexpected package contents. Expected ${expectedPaths.join(", ")}, got ${paths.join(", ")}`);
  }
  const declarations = await readFile(join(build, "dist", "index.d.ts"), "utf8");
  if (/from\s+["'](?:@\/|\.\.\/src\/|src\/)/.test(declarations)) {
    throw new Error("Built declarations contain a source alias or source-tree import");
  }
  const packed = JSON.parse(run("npm", ["pack", "--ignore-scripts", "--json", "--pack-destination", packDir, "--cache", npmCache], build)) as {
    filename: string;
    files: Array<{ path: string }>;
  }[];
  const tarball = join(packDir, packed[0]!.filename);

  const tsConfig = {
    compilerOptions: {
      target: "ES2022", module: "NodeNext", moduleResolution: "NodeNext",
      strict: true, exactOptionalPropertyTypes: true, noUncheckedIndexedAccess: true,
      noEmit: true, skipLibCheck: true, lib: ["ES2022", "DOM"],
      jsx: "react-jsx", jsxImportSource: "yvee",
    },
    files: ["./consumer.auto.tsx"],
  };
  const fixture = `import { DOM, dom, type DOMAttr, type DOMComponent } from "yvee";
import { Fragment, jsx } from "yvee/jsx-runtime";

type BoxProps<T> = { value: T; ref?: DOMAttr["ref"] };
function Box<T>(props: BoxProps<T>, ...children: DOMComponent[]) {
  const value: T = props.value;
  return <section ref={props.ref} data-value={String(value)}>{children}</section>;
}
const numberBox = <Box value={42}><button disabled={false} aria-label="OK" /></Box>;
const text: string = String(numberBox);
const fragment = <><div id="supported" /><input value="typed" /></>;
const valid = <button on={{ click: (event: MouseEvent) => event.preventDefault() }} />;
// @ts-expect-error Generic component props retain their value type.
const wrong = <Box<number> value="nope" />;
// @ts-expect-error Required component props remain required.
const missing = <Box<number> />;
const ref: DOMAttr["ref"] = undefined;
void [text, fragment, valid, wrong, missing, ref, dom, Fragment, jsx, DOM];
`;
  const { jsxImportSource: _automaticSource, ...classicBaseOptions } = tsConfig.compilerOptions;
  const classicConfig = {
    ...tsConfig,
    compilerOptions: {
      ...classicBaseOptions,
      jsx: "react", jsxFactory: "dom", jsxFragmentFactory: "frag",
    },
    files: ["./consumer.classic.tsx"],
  };
  const classicFixture = `import { DOM, dom, frag, type DOMAttr, type DOMComponent } from "yvee";
type ItemProps<T> = { value: T; ref?: DOMAttr["ref"] };
function Item<T>(props: ItemProps<T>, ...children: DOMComponent[]) {
  return <p ref={props.ref} data-value={String(props.value)}>{children}</p>;
}
const item = <Item<number> value={3}><span title="child" /></Item>;
const group = <><div data-mode="classic" /></>;
// @ts-expect-error Generic classic components reject an invalid value type.
const invalid = <Item<number> value="three" />;
void [item, group, invalid, dom, frag, DOM];
`;
  for (const consumer of [npmConsumer, bunConsumer]) {
    await writeFile(join(consumer, "consumer.auto.tsx"), fixture);
    await writeFile(join(consumer, "consumer.classic.tsx"), classicFixture);
    await json(join(consumer, "tsconfig.json"), {
      compilerOptions: { jsx: "react-jsx", jsxImportSource: "yvee" },
    });
    await json(join(consumer, "tsconfig.auto.json"), tsConfig);
    await json(join(consumer, "tsconfig.classic.json"), classicConfig);
  }

  await json(join(npmConsumer, "package.json"), { name: "yvee-npm-consumer", private: true, type: "module", dependencies: { yvee: `file:${tarball}` } });
  run("npm", ["install", "--offline", "--ignore-scripts", "--no-audit", "--no-fund", "--cache", npmCache], npmConsumer);
  await json(join(bunConsumer, "package.json"), { name: "yvee-bun-consumer", private: true, type: "module", dependencies: { yvee: `file:${tarball}` } });
  run("bun", ["install", "--offline", `--cache-dir=${bunCache}`], bunConsumer);

  const tsc = join(root, "node_modules", "typescript", "bin", "tsc");
  for (const consumer of [npmConsumer, bunConsumer]) {
    run("bun", ["run", tsc, "--noEmit", "-p", "tsconfig.auto.json"], consumer);
    run("bun", ["run", tsc, "--noEmit", "-p", "tsconfig.classic.json"], consumer);
  }

  const packageJson = JSON.parse(await readFile(join(build, "package.json"), "utf8")) as {
    exports: Record<string, { default: string; types: string }>;
  };
  for (const [subpath, entry] of Object.entries(packageJson.exports)) {
    if (!entry.default || !entry.types) throw new Error(`Incomplete export ${subpath}`);
  }
  const runtimeCheck = `import assert from "node:assert/strict";
import * as root from "yvee";
import * as runtime from "yvee/jsx-runtime";
import * as devRuntime from "yvee/jsx-dev-runtime";
const [fromRoot, fromRuntime] = await Promise.all([
  root.dom("div", { id: "root" }), runtime.jsx("div", { id: "runtime" }),
]);
assert.ok(fromRoot instanceof root.DOM);
assert.ok(fromRuntime instanceof root.DOM);
assert.equal(runtime.jsxDEV, devRuntime.jsxDEV);
assert.equal(typeof runtime.jsxs, "function");
assert.equal(typeof runtime.Fragment, "function");
`;
  const bunJsxSmoke = `import assert from "node:assert/strict";
import { renderDom } from "yvee";
const rendered = await renderDom(<main><h1>packed JSX</h1><p data-mode="bun">works</p></main>);
assert.match(rendered.ctx, /<h1>packed JSX<\\/h1>/);
assert.match(rendered.ctx, /<p data-mode="bun">works<\\/p>/);
`;
  await writeFile(join(npmConsumer, "runtime-check.mjs"), runtimeCheck);
  await writeFile(join(bunConsumer, "runtime-check.mjs"), runtimeCheck);
  await writeFile(join(npmConsumer, "jsx-smoke.tsx"), bunJsxSmoke);
  await writeFile(join(bunConsumer, "jsx-smoke.tsx"), bunJsxSmoke);
  run("node", ["runtime-check.mjs"], npmConsumer);
  run("bun", ["run", "runtime-check.mjs"], bunConsumer);
  run("bun", ["run", "--bun", "jsx-smoke.tsx"], bunConsumer);
  run("bun", ["run", "--bun", "jsx-smoke.tsx"], bunConsumer, {
    ...process.env,
    NODE_ENV: "production",
  });

  console.log(`Packed consumer gate passed. Tarball files: ${packed[0]!.files.map((file) => file.path).sort().join(", ")}`);
} finally {
  await rm(scratch, { recursive: true, force: true });
}
