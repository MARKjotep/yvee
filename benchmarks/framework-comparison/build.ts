import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { compile } from 'svelte/compiler';
import solidPlugin from '@solidjs/vite-plugin';
import { build as viteBuild } from 'vite';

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
  'yvee-unkeyed': join(source, 'yvee-unkeyed-entry.tsx'),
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

for (const [name, entry] of Object.entries({
  'solid-keyed-entry': join(source, 'solid-keyed-entry.tsx'),
  'solid-unkeyed-entry': join(source, 'solid-unkeyed-entry.tsx'),
})) {
  await viteBuild({
    configFile: false,
    plugins: [solidPlugin()],
    mode: 'production',
    define: { 'process.env.NODE_ENV': '"production"' },
    build: {
      outDir: output,
      emptyOutDir: false,
      minify: true,
      sourcemap: false,
      target: 'es2022',
      lib: { entry, formats: ['es'], fileName: () => `${name}.js` },
      rolldownOptions: { output: { codeSplitting: false } },
    },
  });
}

const manifests = [];
for (const outputFile of result.outputs) {
  const file = outputFile.path;
  const name = file.slice(file.lastIndexOf('/') + 1).replace(/\.js$/, '');
  const bytes = outputFile.size;
  manifests.push({ name, file: file.slice(output.length + 1), bytes });
}
for (const name of ['solid-keyed-entry', 'solid-unkeyed-entry']) {
  const file = `${name}.js`;
  manifests.push({ name, file, bytes: (await Bun.file(join(output, file)).size) });
}
const installedVersions = Object.fromEntries(await Promise.all(
  ['preact', 'react', 'react-dom', 'vue', 'svelte', 'solid-js', '@solidjs/web', '@solidjs/vite-plugin', 'vite'].map(async name => {
    const installed = JSON.parse(await readFile(join(here, '../../node_modules', name, 'package.json'), 'utf8'));
    return [name, installed.version];
  }),
));
installedVersions.yvee = JSON.parse(await readFile(join(here, '../../package.json'), 'utf8')).version;
const manifest = {
  schema: 'yvee-framework-comparison-build-v1',
  generatedAt: new Date().toISOString(),
  build: { runtime: `Bun ${process.versions.bun}`, target: 'browser', minified: true, sourcemaps: false, splitting: false, externalDependencies: false, nodeEnv: 'production', solidBuilder: `Vite ${installedVersions.vite} with @solidjs/vite-plugin ${installedVersions['@solidjs/vite-plugin']}` },
  frameworks: installedVersions,
  bundles: manifests,
  identityFixtures: [
    { name: 'solid-keyed', renderer: '@solidjs/web For keyed by stable row ID', identity: 'stable row ID', syntheticPositional: false },
    { name: 'solid-unkeyed', renderer: '@solidjs/web For with keyed=false', identity: 'current list position', syntheticPositional: false, limitation: 'Solid For keyed=false updates row accessors by list position; stable-ID row identity is not asserted.' },
    { name: 'yvee-keyed', renderer: 'actual keyed() descriptor', identity: 'stable row ID', syntheticPositional: false },
    { name: 'yvee-synthetic-positional', renderer: 'actual keyed() descriptor', identity: 'current list position', syntheticPositional: true, limitation: 'Synthetic positional reuse; not a native Yvee unkeyed-list API.' },
    { name: 'yvee-unkeyed', renderer: 'ordinary State-bound JSX child array', identity: 'not retained across child-array updates', syntheticPositional: false, nativeUnkeyed: true, limitation: 'State-bound child updates serialize and replace the child array; stable-ID row identity is not asserted.' },
  ],
  limitations: ['Solid keyed rows use stable row IDs; Solid unkeyed rows use For keyed=false and therefore positional item reuse. No stable-ID identity assertion is made for unkeyed fixtures.', 'The yvee-unkeyed fixture updates an ordinary State-bound JSX child array; the renderer re-renders that unkeyed child array and does not retain keyed row identity.', 'The separate yvee-synthetic-positional fixture derives keys from current list positions to model positional reuse; it is a synthetic comparator, not an unkeyed Yvee list API.'],
};
await writeFile(join(output, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(JSON.stringify(manifest, null, 2));
