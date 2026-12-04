import { cp, mkdtemp, mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dir, "..");
const release = "0cbd796a1440a3501f5cc15b2b5b30551046c2c5";
const temp = await mkdtemp(join(tmpdir(), "yvee-migration-"));

try {
  const oldDir = join(temp, "old");
  const currentDir = join(temp, "current");
  await mkdir(oldDir);
  const archive = execFileSync("git", ["archive", release], { cwd: root, maxBuffer: 128 * 1024 * 1024 });
  const archiveFile = join(temp, "release.tar");
  await writeFile(archiveFile, archive);
  execFileSync("tar", ["-xf", archiveFile, "-C", oldDir]);

  await mkdir(currentDir);
  for (const item of ["src", "builder.ts", "builder-phases.ts", "tsconfig.json", "tsconfig.build.json"]) {
    await cp(join(root, item), join(currentDir, item), { recursive: true });
  }
  await mkdir(join(currentDir, "node_modules", "@xyrah"), { recursive: true });
  await symlink(join(root, "node_modules", "@xyrah", "oven"), join(currentDir, "node_modules", "@xyrah", "oven"), "dir");
  await symlink(join(root, "node_modules", "typescript"), join(currentDir, "node_modules", "typescript"), "dir");
  execFileSync("bun", ["run", "builder.ts"], { cwd: currentDir, stdio: "inherit" });
  for (const fixture of [oldDir, currentDir]) {
    const modules = join(fixture, "node_modules");
    await mkdir(modules, { recursive: true });
    await symlink(fixture, join(modules, "yvee"), "dir");
  }

  const probePath = join(temp, "probe.mjs");
  await writeFile(probePath, `
const pkg = await import("yvee");
const exported = Object.keys(pkg).sort();
const state = pkg.State({ count: 0 });
let updates = 0;
state.addEventListener("updated", () => updates++);
const original = state.value;
state.value = original;
const sameReferenceUpdates = updates;
state.value = { count: 0 };
const stateResult = { sameReferenceUpdates, equalShapeUpdates: updates };
const rendered = await pkg.renderDom(await pkg.dom("div", { class: "card", title: "migration" }, "hello"));
const Page = pkg.page("/items/:item")(class ItemPage extends pkg.Page {});
const app = new pkg.Yvee({ base: "/console" });
app.register(Page);
const paths = app.listPaths();
const routeMatch = app.listRoutes()[0];
app.dispose();
process.stdout.write(JSON.stringify({
  imports: {
    rootExportCount: exported.length,
    rootExports: exported,
    State: typeof pkg.State,
    Yvee: typeof pkg.Yvee,
    Page: typeof pkg.Page,
    dom: typeof pkg.dom,
    renderDom: typeof pkg.renderDom,
    page: typeof pkg.page,
    jsxRuntime: Object.keys(await import("yvee/jsx-runtime")).sort(),
  },
  state: stateResult,
  render: rendered.ctx,
  routes: { paths, route: routeMatch && { path: routeMatch.path, transport: routeMatch.transport } },
}));
`);
  await cp(probePath, join(oldDir, "probe.mjs"));
  await cp(probePath, join(currentDir, "probe.mjs"));

  const oldOutput = execFileSync("bun", [join(oldDir, "probe.mjs")], { cwd: oldDir, encoding: "utf8" });
  const newOutput = execFileSync("bun", [join(currentDir, "probe.mjs")], { cwd: currentDir, encoding: "utf8" });
  const oldResult = JSON.parse(oldOutput);
  const newResult = JSON.parse(newOutput);
  const oldVersion = JSON.parse(await readFile(join(oldDir, "package.json"), "utf8")).version;
  if (oldVersion !== "0.1.7") throw new Error(`Expected release snapshot version 0.1.7, got ${oldVersion}`);

  console.log(JSON.stringify({
    provenance: { releaseCommit: release, releaseVersion: oldVersion, artifact: "git source snapshot with tracked dist; registry tarball equivalence unverified" },
    old: { ...oldResult, imports: { ...oldResult.imports, rootExports: undefined } },
    current: { ...newResult, imports: { ...newResult.imports, rootExports: undefined } },
    differences: {
      rootExportsAdded: newResult.imports.rootExports.filter((name: string) => !oldResult.imports.rootExports.includes(name)),
      rootExportsRemoved: oldResult.imports.rootExports.filter((name: string) => !newResult.imports.rootExports.includes(name)),
      state: oldResult.state.equalShapeUpdates === newResult.state.equalShapeUpdates ? "same" : "changed",
      rendering: oldResult.render === newResult.render ? "same" : "changed",
      routes: JSON.stringify(oldResult.routes) === JSON.stringify(newResult.routes) ? "same" : "changed",
    },
  }, null, 2));
} finally {
  await rm(temp, { recursive: true, force: true });
}
