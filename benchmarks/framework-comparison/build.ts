import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { compile } from 'svelte/compiler';

const here = dirname(new URL(import.meta.url).pathname);
const source = join(here, 'src');
const output = join(here, 'build');
await mkdir(output, { recursive: true });

const entries: Record<string, string> = {
  vanilla: join(source, 'vanilla-entry.ts'),
  preact: join(source, 'preact-entry.ts'),
  react: join(source, 'react-entry.ts'),
  vue: join(source, 'vue-entry.ts'),
  yvee: join(source, 'yvee-entry.tsx'),
};

for (const keyed of [true, false]) {
  const flavor = keyed ? 'keyed' : 'unkeyed';
  const component = `<script>\nlet rows = $state([]);\nexport function setRows(next) { rows = next; }\n</script>\n<ul>{#each rows as row${keyed ? ' (row.id)' : ''}}<li data-row={row.id} aria-selected={row.selected ? 'true' : undefined}>{row.label}</li>{/each}</ul>\n`;
  const compiled = compile(component, { filename: `App-${flavor}.svelte`, generate: 'client', dev: false });
  const generatedComponent = join(output, `App-${flavor}.js`);
  await writeFile(generatedComponent, compiled.js.code);
  const adapter = join(output, `svelte-${flavor}-entry.js`);
  await writeFile(adapter, `import { mount, unmount } from 'svelte';\nimport App from './App-${flavor}.js';\nwindow.mountComparisonApp = (host) => { const component = mount(App, { target: host }); return { setRows: rows => component.setRows(rows), dispose: () => unmount(component) }; };\n`);
  entries[`svelte-${flavor}`] = adapter;
}

const result = await Bun.build({
  entrypoints: Object.values(entries),
  outdir: output,
  naming: { entry: '[name].js', chunk: 'chunks/[name]-[hash].js', asset: 'assets/[name]-[hash][ext]' },
  target: 'browser', minify: true, sourcemap: 'none', splitting: false,
  conditions: ['browser', 'production'],
  define: { 'process.env.NODE_ENV': '"production"' },
});
if (!result.success) {
  for (const log of result.logs) console.error(log);
  throw new Error('One or more comparison bundles failed.');
}

const manifests = [];
for (const outputFile of result.outputs) {
  const file = outputFile.path;
  const name = file.slice(file.lastIndexOf('/') + 1).replace(/\.js$/, '');
  const bytes = outputFile.size;
  manifests.push({ name, file: file.slice(output.length + 1), bytes });
}
const installedVersions = Object.fromEntries(await Promise.all(
  ['preact', 'react', 'react-dom', 'vue', 'svelte'].map(async name => {
    const installed = JSON.parse(await readFile(join(here, '../../node_modules', name, 'package.json'), 'utf8'));
    return [name, installed.version];
  }),
));
installedVersions.yvee = JSON.parse(await readFile(join(here, '../../package.json'), 'utf8')).version;
const manifest = {
  schema: 'yvee-framework-comparison-build-v1',
  generatedAt: new Date().toISOString(),
  build: { runtime: `Bun ${process.versions.bun}`, target: 'browser', minified: true, sourcemaps: false, splitting: false, externalDependencies: false, nodeEnv: 'production' },
  frameworks: installedVersions,
  bundles: manifests,
  limitations: ['Solid omitted; see src/solid-blocked.md.', 'Yvee exposes keyed list rendering through its actual keyed() descriptor; no unkeyed variant is claimed.'],
};
await writeFile(join(output, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(JSON.stringify(manifest, null, 2));
