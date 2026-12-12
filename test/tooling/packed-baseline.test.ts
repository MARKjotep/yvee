import { describe, expect, it } from "bun:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inspectArchive, options, readGraph, saveReceipt, sha, sizes } from "../../scripts/packed-baseline/audit";
import { fixture, shared } from "../../scripts/packed-baseline/fixture";

async function isolated(check: (path: string) => Promise<void>) {
  const root = await mkdtemp(join(tmpdir(), "yvee-receipt-test-"));
  try { await check(join(root, "test.json")); }
  finally { await rm(root, { recursive: true, force: true }); }
}

describe("packed consumer baselines", () => {
  it("keeps scratch mode; requires a trusted digest for every supplied archive", () => {
    expect(options([]).tarball).toBeUndefined();
    const digest = sha("fixture");
    expect(options(["--tarball", "local.tgz", "--sha256", digest]).sha256).toBe(digest);
    for (const invalid of [
      ["--tarball", "unverified.tgz"], ["--sha256", digest], ["--tarball", "a", "--sha256", "not-hex"],
      ["--unknown"], ["--verify-source"], ["--report", "results.md"], ["--report", "a.json", "--report", "b.json"],
    ]) expect(() => options(invalid)).toThrow();
  });

  it("rejects a mismatched digest before parsing any package", async () => {
    await expect(inspectArchive(Buffer.from("not an archive"), sha("different"))).rejects.toThrow("SHA-256 mismatch");
  });

  it("reports package metadata, declarations, tooling and JS independently", async () => {
    const manifest = JSON.stringify({ name: "yvee", version: "0.0.0" });
    const tar = new Bun.Archive({
      "package/package.json": manifest,
      "package/dist/index.js": "js",
      "package/dist/browser.js": "client",
      "package/dist/server.js": "server",
      "package/dist/index.d.ts": "types",
      "package/tools/cli.ts": "tool",
    });
    const bytes = await tar.bytes();
    const receipt = await inspectArchive(bytes, sha(bytes));
    expect(receipt.bytesByKind).toEqual({ metadata: manifest.length, js: 14, declarations: 5, tooling: 4 });
    expect(receipt.hashes["dist/browser.js"]).toBe(sha("client"));
  });

  it("compresses per response, not as concatenated JS", () => {
    const body = Buffer.from("ab".repeat(200));
    const one = sizes([body]);
    const two = sizes([body, body]);
    expect(two).toEqual({ raw: one.raw * 2, gzip9: one.gzip9 * 2, brotli9: one.brotli9 * 2 });
    expect(two.gzip9).toBeGreaterThan(sizes([Buffer.concat([body, body])]).gzip9);
    expect(sizes([])).toEqual({ raw: 0, gzip9: 0, brotli9: 0 });
  });

  it("uses identical routes, aliases, styles and lazy views under both hosts", () => {
    const split = fixture("split");
    const mirror = fixture("mirrored-universal");
    for (const [name, contents] of Object.entries(shared)) {
      expect(split[name]).toBe(contents);
      expect(mirror[name]).toBe(contents);
    }
    expect(split["server/index.ts"]).toContain("ServerYvee");
    expect(mirror["server/index.ts"]).toBeUndefined();
    expect(mirror["src/index.ts"]).toContain("app.register(Deep).render");
  });

  it("keeps source attribution relative and rejects consumer aliases to package source", async () => {
    await isolated(async path => {
      const graph = (file: string) => JSON.stringify({ outputs: {
        "./entry.js": { inputs: { [file]: { bytesInOutput: 11 } }, bytes: 12, imports: [] },
      } });
      await writeFile(path, graph("/tmp/local/node_modules/yvee/dist/browser.js"));
      expect((await readGraph(path))[0]?.inputs).toEqual([{ file: "node_modules/yvee/dist/browser.js", bytes: 11 }]);
      await writeFile(path, graph("/tmp/local/node_modules/yvee/src/index.ts"));
      await expect(readGraph(path)).rejects.toThrow("Unexpected graph input");
    });
  });

  it("never overwrites an existing measurement", async () => {
    await isolated(async path => {
      await saveReceipt(path, { first: 1 });
      await expect(saveReceipt(path, { second: 2 })).rejects.toThrow();
      expect(JSON.parse(await readFile(path, "utf8"))).toEqual({ first: 1 });
    });
  });
});
