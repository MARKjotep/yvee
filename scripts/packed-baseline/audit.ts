import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, realpath, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { brotliCompressSync, constants, gzipSync } from "node:zlib";

export function options(args: string[]) {
  const { values, tokens } = parseArgs({ args, strict: true, tokens: true, options: {
    tarball: { type: "string" }, sha256: { type: "string" }, report: { type: "string" },
    "verify-source": { type: "boolean" },
  } });
  const seen = new Set<string>();
  for (const token of tokens) {
    if (token.kind !== "option") continue;
    assert.ok(!seen.has(token.name), "Duplicate option: " + token.name);
    seen.add(token.name);
  }
  if (seen.has("tarball") || seen.has("sha256")) {
    assert.ok(values.tarball && /^[a-f0-9]{64}$/i.test(values.sha256 ?? ""), "Supply --tarball and its trusted --sha256 together");
  }
  if (values["verify-source"]) assert.ok(values.report, "--verify-source requires --report");
  if (seen.has("report")) assert.ok(values.report?.endsWith(".json"), "Expected a new .json report path");
  return values;
}

export const sha = (v: Uint8Array | string) => createHash("sha256").update(v).digest("hex");
export function sizes(buffers: Uint8Array[]) {
  const total = { raw: 0, gzip9: 0, brotli9: 0 };
  for (const bytes of buffers) {
    total.raw += bytes.byteLength;
    total.gzip9 += gzipSync(bytes, { level: 9 }).byteLength;
    total.brotli9 += brotliCompressSync(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } }).byteLength;
  }
  return total;
}

export async function inspectArchive(bytes: Uint8Array, expected?: string) {
  const digest = sha(bytes);
  if (expected) assert.equal(digest, expected.toLowerCase(), "Tarball SHA-256 mismatch");
  const members = await new Bun.Archive(bytes).files();
  const hashes: Record<string, string> = Object.create(null);
  const bytesByKind = { js: 0, declarations: 0, tooling: 0, metadata: 0 };
  for (const [path, file] of members) {
    assert.ok(/^package\/[^\\]+$/.test(path) && !path.split("/").some(v => v === "." || v === ".." || !v), "Noncanonical archive path");
    const name = path.slice("package/".length);
    hashes[name] = sha(await file.bytes());
    const kind = name.startsWith("tools/") ? "tooling" : name.endsWith(".d.ts") ? "declarations" : name.endsWith(".js") ? "js" : "metadata";
    bytesByKind[kind] += file.size;
  }
  const metadata = JSON.parse(await members.get("package/package.json")!.text());
  assert.equal(metadata.name, "yvee");
  assert.equal(typeof metadata.version, "string");
  assert.ok(hashes["dist/index.js"] && hashes["dist/browser.js"] && hashes["dist/server.js"]);
  return { digest, hashes, version: String(metadata.version), packed: bytes.byteLength, bytesByKind };
}

export async function checkInstall(app: string, hashes: Record<string, string>) {
  const dir = await realpath(join(app, "node_modules/yvee"));
  assert.equal(dir, join(await realpath(app), "node_modules/yvee"), "Expected a local, non-linked Yvee package");
  for (const [file, expected] of Object.entries(hashes)) {
    assert.equal(sha(await readFile(join(dir, file))), expected, "Installed member differs: " + file);
  }
  for (const subpath of ["", "/browser", "/server", "/jsx-runtime", "/jsx-dev-runtime", "/worker", "/service-worker"]) {
    const file = await realpath(Bun.resolveSync("yvee" + subpath, app));
    assert.equal(file, join(dir, "dist", (subpath === "/jsx-dev-runtime" ? "jsx-runtime" : subpath.slice(1) || "index") + ".js"));
  }
  return { verifiedFiles: Object.keys(hashes).length, resolution: "node_modules/yvee/dist" };
}

export async function saveReceipt(path: string, report: unknown) {
  await writeFile(resolve(path), JSON.stringify(report, null, 2) + "\n", { flag: "wx" });
}

export function observedBuild(cwd: string, entry: string, args: string[], destination: string) {
  // Only the diagnostic repeat uses this child-process preload. Never patch an installed file.
  const result = Bun.spawnSync([process.execPath, "--preload", join(import.meta.dir, "capture.ts"), entry, ...args], {
    cwd, env: { ...process.env, YVEE_GRAPH_RECEIPT: destination }, stdout: "pipe", stderr: "pipe",
  });
  assert.equal(result.exitCode, 0, result.stderr.toString() + result.stdout.toString());
  return result.stdout.toString().trim();
}

export async function readGraph(file: string) {
  const graph = JSON.parse(await readFile(file, "utf8")) as Bun.BuildMetafile;
  return Object.entries(graph.outputs).map(([name, output]) => {
    const inputs = Object.entries(output.inputs).map(([path, data]) => {
      const normalized = path.replaceAll("\\", "/");
      const match = normalized.match(/(?:^|\/)(node_modules\/yvee\/dist\/.*|(?:src|server)\/.*)$/);
      assert.ok(match && !normalized.includes("node_modules/yvee/src/"), "Unexpected graph input: " + normalized);
      return { file: match[1]!, bytes: data.bytesInOutput };
    });
    return {
      file: name.replace(/^\.\//, ""), bytes: output.bytes,
      imports: output.imports.map(edge => ({ kind: edge.kind, path: edge.path })),
      inputs: inputs.sort((a, b) => a.file.localeCompare(b.file)),
    };
  }).sort((a, b) => a.file.localeCompare(b.file));
}

export async function verifiedBuild(options: Bun.BuildConfig, repeat: boolean) {
  const result = await Bun.build(options);
  if (!repeat || !result.success) return result;
  const fingerprint = async (outputs: Bun.BuildArtifact[]) =>
    Promise.all(outputs.map(async file => [file.path, sha(await readFile(file.path))]));
  const before = await fingerprint(result.outputs);
  const after = await Bun.build(options);
  assert.ok(after.success, "Control build repeat failed");
  assert.deepEqual(await fingerprint(after.outputs), before, "Non-reproducible control bytes");
  return after;
}
