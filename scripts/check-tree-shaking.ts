import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import ts from "typescript";

const root = resolve(import.meta.dir, "..");
const scratch = await mkdtemp(join(tmpdir(), "yvee-tree-shaking-"));

type Output = {
  bytes: number;
  entryPoint?: string;
  imports: Array<{ path: string; kind: string; external?: boolean }>;
  inputs: Record<string, { bytesInOutput: number }>;
};
type Metafile = { outputs: Record<string, Output> };
type BuildArtifact = { path: string; kind: string; text(): Promise<string> };
type CaseName = "jsx-only" | "state-only" | "browser" | "server";
const cases: Record<CaseName, { entry: string; target: "browser" | "bun" }> = {
  "jsx-only": { entry: "test/build/tree-shaking/jsx-only.ts", target: "browser" },
  "state-only": { entry: "test/build/tree-shaking/state-only.ts", target: "bun" },
  browser: { entry: "src/browser.ts", target: "browser" },
  server: { entry: "src/server.ts", target: "bun" },
};

function normalized(path: string) {
  return path.replaceAll("\\", "/");
}

function includedInputs(graph: Metafile) {
  const inputs = new Map<string, number>();
  for (const output of Object.values(graph.outputs)) {
    for (const [input, contribution] of Object.entries(output.inputs)) {
      if (contribution.bytesInOutput <= 0) continue;
      const key = normalized(input);
      inputs.set(key, (inputs.get(key) ?? 0) + contribution.bytesInOutput);
    }
  }
  return inputs;
}

function assertAbsent(name: CaseName, inputs: Map<string, number>, pattern: RegExp) {
  const found = [...inputs.keys()].find(path => pattern.test(path));
  if (found) throw new Error(`${name}: unexpected module in emitted graph: ${found}`);
}

function assertPresent(name: CaseName, inputs: Map<string, number>, pattern: RegExp) {
  const found = [...inputs.keys()].find(path => pattern.test(path));
  if (!found) throw new Error(`${name}: expected source module was not attributed to emitted output (${pattern})`);
}

async function build(name: CaseName) {
  const spec = cases[name];
  const outdir = join(scratch, name);
  const result = await Bun.build({
    entrypoints: [join(root, spec.entry)],
    outdir,
    naming: { entry: "entry.js", chunk: "[name]-[hash].js" },
    target: spec.target,
    format: "esm",
    splitting: true,
    minify: true,
    sourcemap: "none",
    metafile: true,
    packages: "bundle",
    external: [],
  });
  if (!result.success || !result.metafile) {
    throw new Error(`${name} build failed: ${result.logs.map(log => log.message).join("\n")}`);
  }
  const graph = result.metafile as Metafile;
  const inputs = includedInputs(graph);
  if (!inputs.size) throw new Error(`${name}: emitted graph has no attributed source inputs`);
  return { graph, inputs, outputs: result.outputs as BuildArtifact[] };
}

const browserRuntimeGlobals = new Set(["Bun", "process", "Buffer", "Deno"]);

function isRuntimeIdentifierReference(node: ts.Identifier) {
  const parent = node.parent;
  if (
    (ts.isPropertyAccessExpression(parent) && parent.name === node) ||
    (ts.isQualifiedName(parent) && parent.right === node) ||
    ((ts.isPropertyAssignment(parent) || ts.isMethodDeclaration(parent) || ts.isPropertyDeclaration(parent)) &&
      parent.name === node) ||
    ((ts.isVariableDeclaration(parent) || ts.isParameter(parent) || ts.isFunctionDeclaration(parent) ||
      ts.isClassDeclaration(parent) || ts.isTypeAliasDeclaration(parent) || ts.isInterfaceDeclaration(parent)) &&
      parent.name === node) ||
    (ts.isBindingElement(parent) && parent.name === node) ||
    (ts.isLabeledStatement(parent) && parent.label === node) ||
    (ts.isBreakStatement(parent) && parent.label === node) ||
    (ts.isContinueStatement(parent) && parent.label === node)
  ) return false;
  return true;
}

async function assertBrowserRuntimeIsolated(graph: Metafile, outputs: BuildArtifact[]) {
  for (const output of Object.values(graph.outputs)) {
    for (const edge of output.imports) {
      if (/^(?:node|bun):/.test(edge.path)) {
        throw new Error(`browser: emitted output imports server builtin ${edge.path}`);
      }
    }
  }

  for (const artifact of outputs) {
    if (artifact.kind !== "entry-point" && artifact.kind !== "chunk") continue;
    const source = await artifact.text();
    const file = ts.createSourceFile(artifact.path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
    const visit = (node: ts.Node) => {
      if (ts.isIdentifier(node) && browserRuntimeGlobals.has(node.text) && isRuntimeIdentifierReference(node)) {
        throw new Error(`browser: emitted output references server runtime global ${node.text} (${artifact.path})`);
      }
      ts.forEachChild(node, visit);
    };
    visit(file);
  }
}

try {
  const results = new Map<CaseName, Awaited<ReturnType<typeof build>>>();
  for (const name of Object.keys(cases) as CaseName[]) results.set(name, await build(name));

  const jsx = results.get("jsx-only")!.inputs;
  assertPresent("jsx-only", jsx, /src\/yvee\/jsx-runtime\.ts$/);
  assertAbsent("jsx-only", jsx, /src\/yvee\/app\//);
  assertAbsent("jsx-only", jsx, /src\/yvee\/platform\//);
  assertAbsent("jsx-only", jsx, /src\/core\/(?:storage|indexeddb)\//);

  const state = results.get("state-only")!.inputs;
  assertPresent("state-only", state, /src\/core\/state\/stateful\.core\.ts$/);
  assertAbsent("state-only", state, /src\/dom\//);
  assertAbsent("state-only", state, /src\/yvee\//);
  assertAbsent("state-only", state, /src\/core\/(?:storage|indexeddb)\//);
  assertAbsent("state-only", state, /src\/yvee\/platform\/(?:request|cookie|websocket|streams|storage)\.ts$/);

  const browser = results.get("browser")!.inputs;
  assertPresent("browser", browser, /src\/yvee\/app\/browser-app\.ts$/);
  assertAbsent("browser", browser, /src\/yvee\/app\/server-app\.ts$/);
  await assertBrowserRuntimeIsolated(results.get("browser")!.graph, results.get("browser")!.outputs);

  const server = results.get("server")!.inputs;
  assertPresent("server", server, /src\/yvee\/app\/server-app\.ts$/);
  assertPresent("server", server, /src\/yvee\/rendering\/server\.tsx?$/);
  assertAbsent("server", server, /src\/yvee\/app\/browser-app\.ts$/);
  assertAbsent("server", server, /src\/yvee\/client\/(?:runtime|mount)(?:\/|\.tsx?$)/);

  for (const name of Object.keys(cases) as CaseName[]) {
    const { graph, inputs } = results.get(name)!;
    console.log(`\n[${name}] emitted output attribution (Bun ${Bun.version})`);
    for (const [outputPath, output] of Object.entries(graph.outputs)) {
      const kind = output.entryPoint ? `entry ${normalized(output.entryPoint)}` : "chunk";
      const attributed = Object.entries(output.inputs)
        .filter(([, contribution]) => contribution.bytesInOutput > 0)
        .sort((a, b) => b[1].bytesInOutput - a[1].bytesInOutput)
        .map(([path, contribution]) => `${normalized(path)}=${contribution.bytesInOutput}`)
        .join(", ") || "—";
      const edges = output.imports.map(edge => `${edge.kind}:${normalized(edge.path)}`).join(", ") || "—";
      console.log(`  ${normalized(outputPath)} (${kind}; ${output.bytes} bytes) -> ${edges}; inputs: ${attributed}`);
    }
    console.log(`  included source modules: ${[...inputs.keys()].sort().join(", ")}`);
  }
  console.log("\nTree-shaking and browser/server source graph checks passed; output and metafiles were isolated and will be removed.");
} finally {
  await rm(scratch, { recursive: true, force: true });
}
