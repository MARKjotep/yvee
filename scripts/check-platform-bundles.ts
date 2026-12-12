import assert from "node:assert/strict";
import { checkInstall, inspectArchive, observedBuild, options, readGraph, saveReceipt, sha, sizes, verifiedBuild } from "./packed-baseline/audit";
import { parseNpmPack } from "./npm-pack-json";
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { brotliCompressSync, gzipSync } from "node:zlib";

const args = options(process.argv.slice(2));
const root = resolve(import.meta.dir, "..");
const scratch = await mkdtemp(join(tmpdir(), "yvee-packed-platform-"));
const build = join(scratch, "build");
const packDir = join(scratch, "pack");
const npmConsumer = join(scratch, "npm-consumer");
const bunConsumer = join(scratch, "bun-consumer");
const npmCache = join(scratch, "npm-cache");
const bunCache = join(scratch, "bun-cache");
const run = (command: string, args: string[], cwd: string) => {
  const result = Bun.spawnSync([command, ...args], { cwd, stdout: "pipe", stderr: "pipe" });
  if (result.stdout.length) process.stdout.write(result.stdout);
  if (result.stderr.length) process.stderr.write(result.stderr);
  if (result.exitCode !== 0) throw new Error(`${command} ${args.join(" ")} failed (${result.exitCode})`);
  return new TextDecoder().decode(result.stdout);
};

try {
  for (const path of [build, packDir, npmConsumer, bunConsumer, npmCache, bunCache]) await mkdir(path);
  if (!args.tarball || args["verify-source"]) {
    for (const path of ["package.json", "builder.ts", "builder-phases.ts", "tsconfig.json", "tsconfig.build.json", "src", "README.md", "LICENSE", ".npmignore", "tools/yvee-cli"]) {
      await cp(join(root, path), join(build, path), { recursive: true });
    }
    await symlink(join(root, "node_modules"), join(build, "node_modules"), "dir");
    if (args["verify-source"]) observedBuild(build, "builder.ts", [], join(scratch, "library"));
    else run("bun", ["run", "build"], build);
  }
  let tarball: string;
  if (args.tarball) {
    tarball = join(packDir, "yvee-input.tgz");
    await cp(resolve(args.tarball), tarball);
  } else {
    const pack = parseNpmPack(run("npm", ["pack", "--ignore-scripts", "--json", "--pack-destination", packDir, "--cache", npmCache], build)) as { filename: string }[];
    tarball = join(packDir, pack[0]!.filename);
  }
  const archive = await inspectArchive(await readFile(tarball), args.sha256);
  console.log("Yvee", archive.version, "SHA-256", archive.digest);
  let library;
  if (args["verify-source"]) {
    const graph = await readGraph(join(scratch, "library.bun.json"));
    const dist = Object.keys(archive.hashes).filter(n => n.startsWith("dist/") && n.endsWith(".js"));
    for (const path of dist) {
      assert.equal(sha(await readFile(join(build, path))), archive.hashes[path], "Source rebuild differs: " + path);
      assert.ok(graph.some(o => "dist/" + o.file === path), "Missing source attribution for " + path);
    }
    const inputs = Array.from(new Set(graph.flatMap(o => o.inputs.map(i => i.file)))).sort();
    const source = await Promise.all(inputs.map(async file => [file, sha(await readFile(join(build, file)))]));
    // The real builder prunes an unreachable empty type-only barrel after Bun emits it.
    const shipped = graph.filter(o => dist.includes("dist/" + o.file));
    library = {
      sourceSha256: sha(JSON.stringify(source)),
      builderSha256: sha(await readFile(join(build, "builder.ts"))),
      graph: shipped,
    };
  }
  const installs: Record<string, Awaited<ReturnType<typeof checkInstall>>> = {};
  const receipts: Array<{ controls: Record<string, unknown>; apps: Awaited<ReturnType<typeof import("./packed-baseline/browser").measureApps>> }> = [];
  const consumers = [{ name: "npm", path: npmConsumer }, { name: "bun", path: bunConsumer }];
  for (const consumer of consumers) {
    await writeFile(join(consumer.path, "package.json"), JSON.stringify({ name: `yvee-${consumer.name}-graph`, private: true, type: "module", dependencies: { yvee: `file:${tarball}` } }));
    if (consumer.name === "npm") run("npm", ["install", "--offline", "--ignore-scripts", "--no-audit", "--no-fund", "--cache", npmCache], consumer.path);
    else run("bun", ["install", "--offline", "--ignore-scripts", `--cache-dir=${bunCache}`], consumer.path);
    installs[consumer.name] = await checkInstall(consumer.path, archive.hashes);
  }

  const route = `class Home extends Page { override body() { return <main><h1>Platform graph</h1><p>same fixture</p></main>; } }
route("/")(Home);
`;
  const rootShared = `import { Page, route } from "yvee";\n${route}`;
  const browserShared = `import { Page, route } from "yvee/browser";\n${route}`;
  const fixtures = {
    "jsx-only": 'import { jsx } from "yvee/jsx-runtime"; globalThis.rendered = jsx("span", { children: "ok" });',
    "state-only": 'import { State } from "yvee"; globalThis.count = State(0);',
    "mixed": browserShared + 'import { BrowserYvee } from "yvee/browser"; import { State } from "yvee"; globalThis.count = State(0); void new BrowserYvee({id:"graph"}).register(Home).mount();',
    "request": 'import { requestJSON } from "yvee"; globalThis.request = requestJSON;',
    "indexeddb": 'import { IndexedDatabase } from "yvee"; globalThis.db = IndexedDatabase;',
    "root-browser": `${rootShared}import { Yvee } from "yvee"; const app = new Yvee({ id: "graph" }); app.register(Home); void app.render();`,
    "root-browser-storage": `${rootShared}import { Yvee, local } from "yvee"; const app = new Yvee({ id: "graph" }); app.register(Home); void app.render(); Reflect.set(globalThis, "graphStorage", local.versioned("graph", { version: 1, validate: (value: unknown): value is string => typeof value === "string", fallback: () => "" }));`,
    "root-browser-socket": `${rootShared}import { Yvee, SocketHub } from "yvee"; const app = new Yvee({ id: "graph" }); app.register(Home); void app.render(); globalThis.graphSocket = SocketHub;`,
    "browser": `${browserShared}import { BrowserYvee } from "yvee/browser"; const app = new BrowserYvee({ id: "graph" }); app.register(Home); void app.mount();`,
    "root-server": `${rootShared}import { Yvee } from "yvee"; const app = new Yvee({ id: "graph" }); app.register(Home); void app.renderHTML("/");`,
    "server": `import { Page, route, ServerYvee } from "yvee/server";\n${route}const app = new ServerYvee({ id: "graph" }); app.register(Home); void app.renderHTML("/");`,
  };
  type BuildName = keyof typeof fixtures;
  type Metafile = { outputs: Record<string, { entryPoint?: string; imports: Array<{ path: string; external?: boolean; kind?: string }>; bytes: number; inputs: Record<string, { bytesInOutput: number }> }> };
  for (const consumer of consumers) {
    const outputRoot = join(scratch, `out-${consumer.name}`);
    await mkdir(outputRoot);
    const results = new Map<BuildName, { graph: Metafile; outdir: string }>();
    for (const [name, source] of Object.entries(fixtures) as Array<[BuildName, string]>) {
      const entry = join(consumer.path, `${name}.tsx`);
      const outdir = join(outputRoot, name);
      await mkdir(outdir);
      await writeFile(entry, source);
      const result = await verifiedBuild({
        entrypoints: [entry], outdir, naming: { entry: "entry.js", chunk: "[name]-[hash].js", asset: "[name]-[hash].[ext]" },
        target: name.endsWith("server") || name === "server" ? "bun" : "browser", format: "esm", splitting: true,
        minify: true, sourcemap: "none", metafile: true, packages: "bundle", external: [],
        loader: { ".css": "file" }, jsx: { runtime: "automatic", importSource: "yvee", development: false },
      }, !!args.report);
      if (!result.success || !result.metafile) throw new Error(`${consumer.name}/${name} bundle failed: ${result.logs.map(log => log.message).join("\n")}`);
      results.set(name, { graph: result.metafile as Metafile, outdir });
    }
    // Service worker consumers must not pull the UI or server facades into their graph.
    const serviceEntry = join(consumer.path, "service-worker.ts");
    await writeFile(serviceEntry, `import { serveOffline, registerServiceWorker } from "yvee/service-worker"; globalThis.yveeServiceWorker = [serveOffline, registerServiceWorker];`);
    const serviceResult = await verifiedBuild({ entrypoints: [serviceEntry], outdir: join(outputRoot, "service-worker"), target: "browser", format: "esm", minify: true, metafile: true }, !!args.report);
    if (!serviceResult.success || !serviceResult.metafile) throw new Error(`${consumer.name}/service-worker bundle failed`);
    const serviceInputs = Object.values((serviceResult.metafile as Metafile).outputs).flatMap(output => Object.keys(output.inputs)).map(path => path.replaceAll("\\", "/"));
    if (!serviceInputs.some(path => /node_modules\/yvee\/dist\/service-worker\.js$/.test(path))) throw new Error(`${consumer.name}/service-worker: missing installed entry`);
    if (serviceInputs.some(path => /node_modules\/yvee\/dist\/(?:index|browser|server)(?:-[^/]*)?\.js$/.test(path))) throw new Error(`${consumer.name}/service-worker: UI or server code entered bundle`);
    const workerEntry = join(consumer.path, "worker.ts");
    await writeFile(workerEntry, `import { workerClient, serveWorker } from "yvee/worker"; globalThis.yveeWorker = [workerClient, serveWorker];`);
    const workerResult = await verifiedBuild({ entrypoints: [workerEntry], outdir: join(outputRoot, "worker"), target: "browser", format: "esm", minify: true, metafile: true }, !!args.report);
    if (!workerResult.success || !workerResult.metafile) throw new Error(`${consumer.name}/worker bundle failed`);
    const workerInputs = Object.values((workerResult.metafile as Metafile).outputs).flatMap(output => Object.keys(output.inputs)).map(path => path.replaceAll("\\", "/"));
    if (!workerInputs.some(path => /node_modules\/yvee\/dist\/worker\.js$/.test(path))) throw new Error(`${consumer.name}/worker: missing installed entry`);
    if (workerInputs.some(path => /node_modules\/yvee\/dist\/(?:index|browser|server)(?:-[^/]*)?\.js$/.test(path))) throw new Error(`${consumer.name}/worker: UI or server code entered bundle`);
    function closure(name: BuildName, includeDynamic = true) {
      const { graph } = results.get(name)!;
      const all = Object.entries(graph.outputs);
      const entry = all.find(([, meta]) => meta.entryPoint?.endsWith(`${name}.tsx`));
      if (!entry) throw new Error(`${consumer.name}/${name}: missing fixture entry output`);
      const outdir = results.get(name)!.outdir;
      const byPath = new Map(all.map(([path, meta]) => [resolve(outdir, path), [path, meta] as const]));
      const reachable = new Set<string>();
      const inputs = new Map<string, number>();
      const visit = (output: string) => {
        const key = resolve(output);
        if (reachable.has(key)) return;
        const found = byPath.get(key);
        if (!found) throw new Error(`${consumer.name}/${name}: missing emitted output ${output}`);
        const [path, meta] = found;
        reachable.add(key);
        for (const [input, contribution] of Object.entries(meta.inputs)) inputs.set(input, (inputs.get(input) ?? 0) + contribution.bytesInOutput);
        for (const edge of meta.imports) if (!edge.external && (includeDynamic || edge.kind !== "dynamic-import")) visit(resolve(dirname(key), edge.path));
      };
      visit(resolve(results.get(name)!.outdir, entry[0]));
      return { graph, reachable, inputs, entry: entry[0] };
    }
    const closures = Object.fromEntries((Object.keys(fixtures) as BuildName[]).map(name => [name, closure(name)])) as Record<BuildName, ReturnType<typeof closure>>;
    const has = (name: BuildName, pattern: RegExp) => [...closures[name].inputs.keys()].some(path => pattern.test(path.replaceAll("\\", "/")));
    for (const name of Object.keys(fixtures) as BuildName[]) {
      if (has(name, /node_modules\/yvee\/dist\/(?:worker|service-worker)\.js$/)) throw new Error(`${consumer.name}/${name}: worker entry entered platform bundle`);
      if (has(name, /(?:^|\/)node_modules\/yvee\/src\//)) throw new Error(`${consumer.name}/${name}: bundle resolved package source instead of installed dist`);
      const expectedEntry = name === "jsx-only" ? "jsx-runtime" : name === "browser" ? "browser" : name === "server" ? "server" : "index";
      // Bun can erase re-export-only facades entirely. Resolution is separately
      // verified against every installed entry; still require an emitted shared module.
      if (name === "jsx-only" && has(name, /node_modules\/yvee\/dist\/index-[^/]+\.js$/)) continue;
      if (!has(name, new RegExp(`node_modules/yvee/dist/${expectedEntry}\\.js$`))) throw new Error(`${consumer.name}/${name}: missing resolved ${expectedEntry} entry`);
      if (name === "browser" && has(name, /node_modules\/yvee\/dist\/server\.js$/)) throw new Error(`${consumer.name}: browser facade attributed server entry`);
      if (name === "server" && has(name, /node_modules\/yvee\/dist\/browser\.js$/)) throw new Error(`${consumer.name}: server facade attributed browser entry`);
    }
    const emittedText = async (name: BuildName) => (await Promise.all([...closures[name].reachable].map(path => readFile(path, "utf8")))).join("\n");
    const texts = Object.fromEntries(await Promise.all((Object.keys(fixtures) as BuildName[]).map(async name => [name, await emittedText(name)]))) as Record<BuildName, string>;
    const diagnostics = {
      storage: "Storage versions must be positive integers.",
      storageInstance: "localStorage",
      websocket: "WebSocket is not available in this environment.",
      ssr: "SSR data must be plain data; use dataFactory for request-owned services.",
    };
    for (const [control, diagnostic] of [["root-browser-storage", diagnostics.storage], ["root-browser-storage", diagnostics.storageInstance], ["root-browser-socket", diagnostics.websocket], ["server", diagnostics.ssr]] as const) {
      if (!texts[control].includes(diagnostic)) throw new Error(`${consumer.name}/${control}: positive control missing diagnostic ${diagnostic}`);
    }
    for (const [name, diagnostic] of [["root-browser", diagnostics.storage], ["root-browser", diagnostics.storageInstance], ["browser", diagnostics.storage], ["browser", diagnostics.websocket], ["browser", diagnostics.ssr]] as const) {
      if (texts[name].includes(diagnostic)) throw new Error(`${consumer.name}/${name}: unexpected implementation diagnostic ${diagnostic}`);
    }
    const measure = async (name: BuildName) => {
      const c = closure(name, false);
      const ordered = [...c.reachable].sort();
      const buffers = await Promise.all(ordered.map(path => readFile(path)));
      const packageInputs = [...c.inputs.entries()].filter(([path, bytes]) => path.includes("node_modules/yvee/dist/") && bytes > 0).map(([path, bytes]) => ({ path: path.replaceAll("\\", "/"), bytes }));
      if (!packageInputs.length || packageInputs.some(({ path }) => !path.endsWith(".js"))) throw new Error(`${consumer.name}/${name}: source attribution did not map to emitted package JavaScript`);
      const attributionToEmittedOutputs = packageInputs.map(input => {
        const outputs = Object.entries(c.graph.outputs).flatMap(([output, metadata]) => {
          if (!c.reachable.has(resolve(results.get(name)!.outdir, output))) return [];
          const contribution = Object.entries(metadata.inputs).find(([path, value]) => path.replaceAll("\\", "/") === input.path && value.bytesInOutput > 0)?.[1];
          return contribution ? [{ path: resolve(results.get(name)!.outdir, output).replaceAll("\\", "/"), bytes: metadata.bytes, packageBytesInOutput: contribution.bytesInOutput }] : [];
        });
        if (!outputs.length) throw new Error(`${consumer.name}/${name}: attributed module ${input.path} has no reachable emitted output`);
        return { ...input, emittedOutputs: outputs };
      });
      const raw = buffers.reduce((bytes, buffer) => bytes + buffer.byteLength, 0);
      const gzip = buffers.reduce((bytes, buffer) => bytes + gzipSync(buffer, { level: 9 }).byteLength, 0);
      const brotli = buffers.reduce((bytes, buffer) => bytes + brotliCompressSync(buffer).byteLength, 0);
      return { raw, gzip, brotli, attributionToEmittedOutputs };
    };
    if (args.report) {
      const controls = Object.fromEntries(await Promise.all((Object.keys(fixtures) as BuildName[]).map(async name => {
        const initial = closure(name, false);
        const sizesByFile = sizes(await Promise.all([...initial.reachable].sort().map(file => readFile(file))));
        const contributions = Object.fromEntries([...initial.inputs.entries()]
          .map(([file, bytes]) => [file.replaceAll("\\", "/").split("node_modules/yvee/dist/")[1], bytes] as const)
          .filter(([file, bytes]) => file && bytes > 0));
        return [name, { ...sizesByFile, contributions }];
      })));
      for (const [name, result] of [["worker", workerResult], ["service-worker", serviceResult]] as const) {
        controls[name] = sizes(await Promise.all(result.outputs.map(o => readFile(o.path))));
      }
      const { measureApps } = await import("./packed-baseline/browser");
      const apps = await measureApps(consumer.path);
      const receipt = { controls, apps };
      if (receipts[0]) assert.deepEqual(receipt, receipts[0], "npm/Bun receipts differ");
      receipts.push(receipt);
    }
    if (args.report) continue; // The structured report replaces scratch-path diagnostics.
    for (const [left, right] of [["root-browser", "browser"], ["root-browser", "root-browser-storage"], ["root-server", "server"]] as const) {
      const [a, b] = await Promise.all([measure(left), measure(right)]);
      console.log(`${consumer.name} installed tarball: ${left} vs ${right} (same JSX route behavior; Bun bundler ${Bun.version}; minified ESM, initial static closure)`);
      console.log(JSON.stringify({ [left]: a, [right]: b }, null, 2));
    }
  }
  if (args.report) {
    assert.equal(receipts.length, 2);
    await saveReceipt(args.report, {
      schema: 1, controlRepeats: 2, bundler: "Bun " + Bun.version, npm: run("npm", ["--version"], scratch).trim(),
      compression: "sum of unique files, gzip level 9 and Brotli quality 9",
      package: archive, installs, lockSha256: sha(await readFile(join(root, "bun.lock"))), library,
      controlsSha256: sha(JSON.stringify(fixtures)), ...receipts[0],
    });
  }
  console.log("Packed platform bundle comparisons passed for npm and Bun tarball installs; attributed modules map to emitted package dist JavaScript.");
} finally {
  await rm(scratch, { recursive: true, force: true });
}
