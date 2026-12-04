import { expect, it } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

it("drops unused animation presets from a production browser bundle", async () => {
  const directory = await mkdtemp(join(tmpdir(), "qt-animation-bundle-"));
  try {
    const entry = join(directory, "entry.ts");
    const qt = JSON.stringify(fileURLToPath(new URL("../src/index.ts", import.meta.url)));
    await writeFile(entry, `import { $, fadeIn } from ${qt}; $("#panel")?.animate(fadeIn());`);
    const result = await Bun.build({ entrypoints: [entry], target: "browser", minify: true });
    expect(result.success).toBe(true);
    const output = await result.outputs[0]!.text();
    expect(output).toContain("opacity");
    expect(output).not.toContain("360deg");
    expect(output).not.toContain("translate");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
