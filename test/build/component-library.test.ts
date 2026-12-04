import { expect, it } from "bun:test";
import { cp, mkdtemp, mkdir, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

it("keeps Yvee external in a component package and shares the consumer Stateful class", async () => {
  const scratch = await mkdtemp(join(tmpdir(), "yvee-component-library-"));
  try {
    const outputDir = join(scratch, "dist");
    const consumerModules = join(scratch, "node_modules");
    await mkdir(consumerModules, { recursive: true });
    await symlink(join(process.cwd()), join(consumerModules, "yvee"), "dir");
    const consumerEntry = join(scratch, "consumer.mjs");
    await Bun.write(consumerEntry, 'export { Stateful } from "yvee";\n');

    const build = await Bun.build({
      entrypoints: [join(process.cwd(), "test/build/component-library/component.ts")],
      outdir: outputDir,
      target: "bun",
      format: "esm",
      external: ["yvee"],
    });
    expect(build.success).toBe(true);
    expect(build.outputs).toHaveLength(1);

    const output = build.outputs[0];
    if (!output) throw new Error("Component package build did not emit an entry");
    const emitted = await output.text();
    expect(emitted).toMatch(/from\s*["']yvee["']/);
    expect(emitted).not.toContain("class Stateful");

    const componentPackage = await import(pathToFileURL(output.path).href);
    const consumerYvee = await import(pathToFileURL(consumerEntry).href);
    const state = componentPackage.createComponentState("ready");
    expect(state).toBeInstanceOf(consumerYvee.Stateful);
    expect(state.value).toBe("ready");
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
});

it("documents class-identity separation between intentional physical runtime copies", async () => {
  const scratch = await mkdtemp(join(tmpdir(), "yvee-duplicate-runtime-"));
  try {
    const first = join(scratch, "first");
    const second = join(scratch, "second");
    await cp(join(process.cwd(), "dist"), first, { recursive: true });
    await cp(join(process.cwd(), "dist"), second, { recursive: true });

    const runtimeA = await import(pathToFileURL(join(first, "index.js")).href);
    const runtimeB = await import(pathToFileURL(join(second, "index.js")).href);
    const state = runtimeA.State("owned by runtime A");

    expect(state).toBeInstanceOf(runtimeA.Stateful);
    expect(state).not.toBeInstanceOf(runtimeB.Stateful);
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
});
