import { expect, it } from "bun:test";
import { mkdir, mkdtemp, readFile, readlink, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { fixture } from "../../scripts/packed-baseline/fixture";

it("accepts installed dependencies and the linked Yvee runtime, but rejects unrelated links without replacing output", async () => {
  const scratch = await realpath(await mkdtemp(join(tmpdir(), "yvee-mirrored-deps-")));
  try {
    const app = join(scratch, "app"), repo = process.cwd();
    const yvee = join(app, "node_modules/yvee");
    await mkdir(join(app, "node_modules/.bin"), { recursive: true });
    await symlink(repo, yvee);
    await symlink(join(yvee, "tools/yvee-cli/cli.ts"), join(app, "node_modules/.bin/yvee"));
    for (const [name, contents] of Object.entries(fixture("mirrored-universal"))) {
      const path = join(app, name);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, contents);
    }
    const physical = join(app, "node_modules/physical-dep");
    await mkdir(physical, { recursive: true });
    await writeFile(join(physical, "package.json"), JSON.stringify({ name: "physical-dep", main: "index.js" }));
    await writeFile(join(physical, "index.js"), 'export const marker = "physical marker";');
    const outside = join(scratch, "different-folder");
    await mkdir(outside);
    await writeFile(join(outside, "package.json"), JSON.stringify({ name: "@scope/linked-dep", main: "index.js" }));
    await writeFile(join(outside, "index.js"), 'export const marker = "linked marker";');
    await mkdir(join(app, "node_modules/@scope"));
    await symlink(outside, join(app, "node_modules/@scope/linked-dep"));
    const entry = join(app, "src/index.ts"), original = await readFile(entry, "utf8");
    const build = () => Bun.spawnSync([process.execPath, join(app, "node_modules/.bin/yvee"), "build"], { cwd: app, stdout: "pipe", stderr: "pipe" });
    const rejectLink = async () => {
      await writeFile(entry, 'import { marker } from "@scope/linked-dep"; console.log(marker);\n' + original);
      const result = build(), message = result.stderr.toString() + result.stdout.toString();
      expect(result.exitCode).not.toBe(0);
      expect(message).toContain('package "@scope/linked-dep"');
      expect(message).toContain(join(outside, "index.js"));
      expect(message).toContain("Install a physical copy in the app's node_modules");
      expect(message).toContain("linked or hoisted");
    };
    await rejectLink();
    expect(await Bun.file(join(app, "client/index.js")).exists()).toBe(false);
    await writeFile(entry, 'export { marker } from "physical-dep";\n' + original);
    const success = build();
    expect(success.exitCode, success.stderr.toString()).toBe(0);
    const active = await readlink(join(app, "client"));
    const { default: renderer, marker } = await import(pathToFileURL(join(app, "client/index.js")).href);
    expect(marker).toBe("physical marker");
    const rendered = await renderer.withStatus({ url: "http://localhost/nested/deep", signal: new AbortController().signal });
    expect(rendered.status).toBe(200);
    expect(rendered.html).toContain("First region");
    await rejectLink();
    expect(await readlink(join(app, "client"))).toBe(active);
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}, 30000);
