import { createHash } from "node:crypto";
import { cp, mkdtemp, mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dir, "..");
const tarball = resolve(process.argv[2] ?? "");
if (!process.argv[2]) throw new Error("Usage: bun run scripts/check-yvee-migration-tarball.ts <path-to-yvee-0.1.7.tgz>");
const expectedIntegrity = "sha512-+LKo0BfShndSJGl34E9DteqI0dGHgGmVAxJ8GOC9MlRs1YLs6RXN0EYqiVN3thg7QxtxeQbarVF2UDGY1yhG0g==";
const tarBytes = await readFile(tarball);
const integrity = `sha512-${createHash("sha512").update(tarBytes).digest("base64")}`;
const sha256 = createHash("sha256").update(tarBytes).digest("hex");
if (integrity !== expectedIntegrity) throw new Error(`Tarball integrity mismatch: ${integrity}`);

const temp = await mkdtemp("/private/tmp/yvee-y14-09/fixture-");
try {
  const oldDir = join(temp, "old");
  const currentDir = join(temp, "current");
  await mkdir(oldDir);
  execFileSync("tar", ["-xzf", tarball, "--strip-components=1", "-C", oldDir]);

  const oldPackage = JSON.parse(await readFile(join(oldDir, "package.json"), "utf8"));
  if (oldPackage.name !== "yvee" || oldPackage.version !== "0.1.7") {
    throw new Error(`Expected yvee@0.1.7, got ${oldPackage.name}@${oldPackage.version}`);
  }

  await mkdir(currentDir);
  for (const item of ["src", "builder.ts", "package.json", "tsconfig.json", "tsconfig.build.json"]) {
    await cp(join(root, item), join(currentDir, item), { recursive: true });
  }
  await mkdir(join(currentDir, "node_modules", "@xyrah"), { recursive: true });
  await symlink(join(root, "node_modules", "@xyrah", "oven"), join(currentDir, "node_modules", "@xyrah", "oven"), "dir");
  await symlink(join(root, "node_modules", "typescript"), join(currentDir, "node_modules", "typescript"), "dir");
  execFileSync("bun", ["run", "builder.ts"], { cwd: currentDir, stdio: "inherit" });

  for (const fixture of [oldDir, currentDir]) {
    await mkdir(join(fixture, "node_modules"), { recursive: true });
    await symlink(fixture, join(fixture, "node_modules", "yvee"), "dir");
  }

  const probePath = join(temp, "probe.mjs");
  await writeFile(probePath, `
const pkg = await import("yvee");
const exported = Object.keys(pkg).sort();
const jsx = await import("yvee/jsx-runtime");
const manifest = JSON.parse(await (await import("node:fs/promises")).readFile(new URL("./package.json", import.meta.url), "utf8"));
const platformSubpaths = await Promise.all(["yvee/browser", "yvee/server"].map(async name => {
  const path = "./" + name.slice("yvee/".length);
  if (!Object.hasOwn(manifest.exports, path)) return { name, available: false, reason: "not exported by this package manifest" };
  try { const module = await import(name); return { name, available: true, exportCount: Object.keys(module).length }; }
  catch (error) { return { name, available: false, error: String(error).split("\\n")[0] }; }
}));
const state = pkg.State({ count: 0 });
let updates = 0;
state.addEventListener("updated", () => updates++);
const original = state.value;
state.value = original;
const sameReferenceUpdates = updates;
state.value = { count: 0 };
const equalShapeUpdates = updates;
const rendered = await pkg.renderDom(await pkg.dom("div", { class: "card", title: "migration" }, "hello"));
const Page = pkg.page("/items/:item")(class ItemPage extends pkg.Page {});
const app = new pkg.Yvee({ base: "/console" });
app.register(Page);
const routes = app.listRoutes();
const result = {
  imports: { root: exported, jsx: Object.keys(jsx).sort(), platformSubpaths },
  state: { sameReferenceUpdates, equalShapeUpdates },
  rendering: rendered.ctx,
  routes: { paths: app.listPaths(), route: routes[0] && { path: routes[0].path, transport: routes[0].transport } },
};
app.dispose();
process.stdout.write(JSON.stringify(result));
`);
  const oldProbePath = join(oldDir, "probe.mjs");
  const currentProbePath = join(currentDir, "probe.mjs");
  await cp(probePath, oldProbePath);
  await cp(probePath, currentProbePath);
  const oldOutput = execFileSync("bun", [oldProbePath], { cwd: oldDir, encoding: "utf8" });
  const currentOutput = execFileSync("bun", [currentProbePath], { cwd: currentDir, encoding: "utf8" });
  const oldResult = JSON.parse(oldOutput);
  const currentResult = JSON.parse(currentOutput);

  // Ensure the two newly published platform entries are resolvable in the current package.
  console.log(JSON.stringify({
    provenance: { package: `${oldPackage.name}@${oldPackage.version}`, npmIntegrity: integrity, sha256, size: tarBytes.byteLength },
    old: { imports: { rootCount: oldResult.imports.root.length, jsx: oldResult.imports.jsx, platformSubpaths: oldResult.imports.platformSubpaths }, state: oldResult.state, rendering: oldResult.rendering, routes: oldResult.routes },
    current: { imports: { rootCount: currentResult.imports.root.length, jsx: currentResult.imports.jsx, platformSubpaths: currentResult.imports.platformSubpaths }, state: currentResult.state, rendering: currentResult.rendering, routes: currentResult.routes },
    differences: {
      rootExportsAdded: currentResult.imports.root.filter((name: string) => !oldResult.imports.root.includes(name)),
      rootExportsRemoved: oldResult.imports.root.filter((name: string) => !currentResult.imports.root.includes(name)),
      jsxExportsAdded: currentResult.imports.jsx.filter((name: string) => !oldResult.imports.jsx.includes(name)),
      jsxExportsRemoved: oldResult.imports.jsx.filter((name: string) => !currentResult.imports.jsx.includes(name)),
      state: JSON.stringify(oldResult.state) === JSON.stringify(currentResult.state) ? "same" : "changed",
      rendering: oldResult.rendering === currentResult.rendering ? "same" : "changed",
      routes: JSON.stringify(oldResult.routes) === JSON.stringify(currentResult.routes) ? "same" : "changed",
    },
  }, null, 2));
} finally {
  await rm(temp, { recursive: true, force: true });
}
