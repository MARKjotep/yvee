import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative, resolve, sep } from "node:path";
import { Oven } from "../test/compat/oven/index";

const root = resolve(import.meta.dir, "..");
const sourcePath = join(root, "examples/yvee-bun/public/assets/greenhouse-hero.png");
const originalBytes = await readFile(sourcePath);
const scratch = await mkdtemp(join(tmpdir(), "yvee-oven-asset-hashing-"));
const publicPath = "/__oven-hash-check__/";

type BuildResult = { assetName: string; assetBytes: Buffer; bundleText: string };

async function listFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? listFiles(path) : [path];
  }));
  return nested.flat();
}

async function build(label: string, bytes: Buffer): Promise<BuildResult> {
  const inputDir = join(scratch, `${label}-input`);
  const outputDir = join(scratch, `${label}-output`);
  await mkdir(inputDir);
  await mkdir(outputDir);
  await writeFile(join(inputDir, "fixture.png"), bytes);
  await writeFile(join(inputDir, "entry.ts"), 'import imageUrl from "./fixture.png";\nexport default imageUrl;\n');

  await new Oven({
    files: ["entry.ts"],
    dir: inputDir,
    out: outputDir,
    target: "browser",
    hashAsset: true,
    build: { publicPath, format: "esm" },
  }).build();

  const emittedFiles = await listFiles(outputDir);
  const assets: Array<{ path: string; bytes: Buffer }> = [];
  for (const path of emittedFiles) {
    const data = await readFile(path);
    if (data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
      assets.push({ path, bytes: data });
    }
  }
  if (assets.length !== 1) throw new Error(`${label}: expected one emitted PNG asset, found ${assets.length}`);
  const asset = assets[0]!;
  if (!asset.bytes.equals(bytes)) throw new Error(`${label}: emitted PNG bytes differ from the source`);

  const assetName = relative(outputDir, asset.path).split(sep).join("/");
  const hashSegment = assetName.match(/-[^/]+\.png$/)?.[0];
  if (!hashSegment || hashSegment === "-.png") throw new Error(`${label}: emitted asset name has no nonempty hash segment: ${assetName}`);

  const bundleFiles = emittedFiles.filter((path) => path.endsWith(".js"));
  const bundleText = (await Promise.all(bundleFiles.map((path) => readFile(path, "utf8")))).join("\n");
  const expectedUrl = `${publicPath}./${assetName}`;
  if (!bundleText.includes(expectedUrl)) {
    throw new Error(`${label}: bundle does not contain configured publicPath URL ${expectedUrl}; emitted bundle: ${bundleText}`);
  }

  return { assetName, assetBytes: asset.bytes, bundleText };
}

try {
  const changedBytes = Buffer.from(originalBytes);
  changedBytes[changedBytes.length - 1] = changedBytes[changedBytes.length - 1]! ^ 1;

  const first = await build("first", originalBytes);
  const repeated = await build("repeated", originalBytes);
  const changed = await build("changed", changedBytes);

  if (first.assetName !== repeated.assetName) {
    throw new Error(`identical inputs produced different asset names: ${first.assetName} vs ${repeated.assetName}`);
  }
  if (!first.assetBytes.equals(repeated.assetBytes)) throw new Error("identical inputs produced different asset bytes");
  if (first.assetName === changed.assetName) throw new Error("changing one source byte did not change the emitted asset name");

  console.log("Oven hashAsset PNG build check passed.");
  console.log(`Stable asset: ${first.assetName}`);
  console.log(`Changed-byte asset: ${changed.assetName}`);
  console.log(`Configured URL prefix: ${publicPath}`);
} finally {
  await rm(scratch, { recursive: true, force: true });
}
