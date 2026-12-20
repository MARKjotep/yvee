import { builtinModules } from "node:module";
import { randomUUID } from "node:crypto";
import { lstat, mkdir, readFile, readdir, readlink, realpath, rename, rm, rmdir, symlink, writeFile } from "node:fs/promises";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { buildBrowserGraph } from "./browser-build";

function child(root:string, path:string) { return path.startsWith(root + sep); }

// Bun may have discarded the symlink spelling by onLoad. Match package
// directories only after rejection, without taking over Bun's resolution.
async function outsideImport(file: string, imports: Map<string, Set<string>>) {
  const checked = new Set<string>();
  for (const [name, directories] of imports) {
    for (const start of directories) {
      for (let dir = start; ; dir = dirname(dir)) {
        const candidate = join(dir, "node_modules", name);
        if (checked.has(candidate)) break;
        checked.add(candidate);
        const target = await realpath(candidate).catch(() => undefined);
        if (target && (file === target || child(target, file))) {
          return Error(`Universal import outside sourceRoot: package "${name}" resolves to ${file}. ` +
            "This linked or hoisted dependency resolves outside both sourceRoot and the app's node_modules. " +
            "Install a physical copy in the app's node_modules. " +
            "Only the linked Yvee runtime shipped with the app's installed Yvee CLI is exempt.");
        }
        if (dir === dirname(dir)) break;
      }
    }
  }
  return Error("Universal import outside sourceRoot: " + file +
    ". Check that links resolve inside sourceRoot or the app's node_modules.");
}

// Compare paths conservatively across case-insensitive and Unicode-normalizing filesystems.
function pathKey(path: string) { return path.normalize("NFC").toLowerCase(); }
function folder(value:unknown) {
  if(typeof value!=="string" || !/^[\w-]+(?:\/[\w-]+)*$/.test(value) || value.split("/").some(s=>["server","node_modules"].includes(pathKey(s)))) throw Error("Expected an ordinary project-relative directory");
  return value;
}
async function realDirectory(path:string) {
  try { await mkdir(path); } catch(e) { if((e as NodeJS.ErrnoException).code!=="EEXIST")throw e; }
  if(!(await lstat(path)).isDirectory())throw Error("Expected a real directory: "+path);
}
type ClientCleanup = { keepExact: string[]; keepSuffix: string[] };
function clientCleanup(value: unknown): ClientCleanup | undefined {
  if (value === undefined) return;
  if (value === null || typeof value !== "object" || Array.isArray(value) ||
      Object.keys(value).some(key => key !== "keepExact" && key !== "keepSuffix")) {
    throw Error("clientCleanup must be an object with only keepExact and keepSuffix");
  }
  const config = value as Record<string, unknown>;
  const names = (key: string): string[] => {
    const list = config[key];
    if (list === undefined) return [];
    if (!Array.isArray(list) || list.some(x => typeof x !== "string" ||
        !x.trim() || x.trim() !== x || x === "." || x === ".." ||
        /[\\/\x00-\x1f\x7f*?]/.test(x)) || new Set(list).size !== list.length) {
      throw Error("clientCleanup." + key + " must contain unique nonempty literal basenames or suffixes");
    }
    return list;
  };
  return { keepExact: names("keepExact"), keepSuffix: names("keepSuffix") };
}

async function keepClientFiles(
  root: string, out: string, rules: ClientCleanup,
  record: (name: string, bytes: Uint8Array, immutable: boolean) => void,
  directory = root,
) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const name = entry.name, path = join(directory, name);
    if (entry.isDirectory()) {
      await keepClientFiles(root, out, rules, record, path);
    } else if (!entry.isFile()) {
      throw Error("Refusing client cleanup with a symlink or special file: " + relative(root, path));
    } else if (rules.keepExact.includes(name) || rules.keepSuffix.some(suffix => name.endsWith(suffix))) {
      const rel = relative(root, path);
      if (/(?:^|\/)(?:\.[^/]+|server)(?:\/|$)|\.(?:map|pem|key|sqlite|db)$/i.test(rel)) {
        throw Error("Cannot keep private client file: " + rel);
      }
      const bytes = await readFile(path), dest = join(out, rel);
      record(rel, bytes, false);
      await mkdir(dirname(dest), { recursive: true });
      await writeFile(dest, bytes, { flag: "wx" });
    }
  }
}

export async function mirrored(root:string, config:Record<string,unknown>, entry:string, tsconfig:string, base:string, external:string[]) {
  const cleanup = clientCleanup(config.clientCleanup);
  const source = join(root, folder(config.sourceRoot === undefined ? "src" : config.sourceRoot));
  const dest = join(root, folder(config.publicOut === undefined ? "client" : config.publicOut));
  if(await realpath(source)!==source || dirname(entry)!==source || !/^index\.[jt]sx?$/.test(basename(entry)))throw Error("Universal browserEntry must be sourceRoot/index.ts[x] or index.js[x]");
  const srcKey = pathKey(source), outKey = pathKey(dest);
  if (!child(root, dest) || outKey === srcKey || child(outKey, srcKey) || child(srcKey, outKey) ||
      await realpath(dirname(dest)) !== dirname(dest)) throw Error("Unsafe or overlapping publicOut");
  // Bun resolves link: packages to their physical path before onLoad. Only
  // allow the runtime shipped beside this CLI, and only when installed as yvee.
  const installed=join(root,"node_modules","yvee");
  const cliPackage=await realpath(resolve(import.meta.dir,"../.."));
  const installedPackage=await realpath(installed).catch(()=>undefined);
  const linkedDist=join(cliPackage,"dist");
  const linkedRuntime=installedPackage===cliPackage
    && !child(join(root,"node_modules"),cliPackage)
    && (await lstat(installed).catch(()=>undefined))?.isSymbolicLink()
    && await realpath(linkedDist).catch(()=>undefined)===linkedDist;
  const store=join(root,".yvee","mirrored");
  await realDirectory(dirname(store)); await realDirectory(store);
  const lock=join(store,"build.lock");
  try{await mkdir(lock);}catch(e){if((e as NodeJS.ErrnoException).code==="EEXIST")throw Error("A mirrored build holds "+lock+"; if it was interrupted, confirm no build is running before removing the empty lock");throw e;}
  try {
  const info = await lstat(dest).catch(e => { if (e.code !== "ENOENT") throw e; });
  // lstat can resolve an alias while retaining the spelling passed by the caller.
  if (info && !(await readdir(dirname(dest))).includes(basename(dest))) {
    throw Error("Use the exact directory name for publicOut: " + dest);
  }
  const publicOut = relative(root, dest);
  let old: string | undefined;
  if (info?.isSymbolicLink()) {
    old = resolve(dirname(dest), await readlink(dest));
    if(dirname(dirname(old))!==store || !/^generation-[a-f0-9-]{36}$/.test(basename(dirname(old))) || basename(old)!=="public" || await realpath(old)!==old || JSON.parse(await readFile(join(dirname(old),"manifest.json"),"utf8")).publicOut!==publicOut)throw Error("Refusing to replace unmanaged publicOut");
  } else if (info && (!cleanup || !info.isDirectory())) {
    throw Error("Refusing to replace unmanaged publicOut: " + dest);
  }
  const id=randomUUID(), generation=join(store,"generation-"+id), out=join(generation,"public"), link=dest+".yvee-"+id;
  await mkdir(generation); await mkdir(out);
  const prefix=base==="/"?"":base, css=new Map<string,Buffer>(), names=new Set<string>();
  const imports = new Map<string, Set<string>>();
  const plugin:Bun.BunPlugin={name:"yvee-universal-sources",setup(builder){
    builder.onResolve({filter:/.*/},({path,importer})=>{
      if(path==="yvee/server" || path==="bun" || path.startsWith("bun:") || path.startsWith("node:") || builtinModules.includes(path))throw Error("Server-only import in universal graph: "+path);
      const name = path.match(/^(?:@[\w.-]+\/)?[\w-][\w.-]*(?=\/|$)/)?.[0];
      if (name && importer) {
        if (!imports.has(name)) imports.set(name, new Set());
        imports.get(name)!.add(dirname(importer));
      }
      return undefined;
    });
    builder.onLoad({filter:/.*/,namespace:"file"},async ({path})=>{
      const file=await realpath(path);
      const dependency=child(join(root,"node_modules"),file);
      const runtime=linkedRuntime && child(linkedDist,file) && /\.[cm]?js$/.test(file);
      if(!child(source,file)&&!dependency&&!runtime)throw await outsideImport(file, imports);
      if(/(?:^|\/)(?:\.[^/]+|server)(?:\/|$)|\.(?:map|pem|key|sqlite|db)$/i.test(relative(runtime?linkedDist:dependency?root:source,file)))throw Error("Private universal input: "+path);
      if(!file.endsWith(".css"))return;
      if(!child(source,file))throw Error("Mirrored CSS must be under sourceRoot: "+path);
      const name=relative(source,file), bytes=await readFile(file);
      css.set(name,bytes);
      return {loader:"js",contents:"export default "+JSON.stringify(prefix+"/"+name.split(sep).map(encodeURIComponent).join("/"))};
    });
  }};
  try {
    const result=await buildBrowserGraph({root:source,entrypoints:[entry],jsx:{runtime:"automatic",importSource:"yvee"},outdir:out,target:"browser",tsconfig,external,minify:true,sourcemap:"none",plugins:[plugin],define:{__YVEE_BASE__:JSON.stringify(base)},naming:{entry:"[dir]/[name].[ext]",chunk:"[dir]/[name]-[hash].[ext]",asset:"[dir]/[name].[ext]"}});
    if(!result.success)throw Error(result.logs.map(String).join("\n"));
    const assets:Record<string,{file:string;immutable:boolean;sha256:string}>={};
    function record(name:string, bytes:Uint8Array, immutable:boolean){
      const key=pathKey(name);
      if(!child(out,resolve(out,name))||names.has(key)||name.split(sep).some(s=>s.startsWith("."))||name.endsWith(".map"))throw Error("Unsafe or conflicting mirrored asset: "+name);
      names.add(key);
      assets[prefix+"/"+name.split(sep).map(encodeURIComponent).join("/")]={file:cleanup?name:"public/"+name,immutable,sha256:Bun.CryptoHasher.hash("sha256",bytes,"hex")};
    }
    for(const item of result.outputs)record(relative(out,item.path),new Uint8Array(await item.arrayBuffer()),item.kind==="chunk"&&/-[\w]+\.js$/.test(item.path));
    for(const [name,bytes] of css){record(name,bytes,false);const path=join(out,name);await mkdir(dirname(path),{recursive:true});await writeFile(path,bytes);}
    const checked=Bun.spawnSync([process.execPath,"-e", "const r=(await import(process.argv[1])).default;if(typeof r?.withStatus!=='function')throw Error('Universal default export must implement withStatus({url,signal})');process.exit(0)",pathToFileURL(join(out,"index.js")).href],{cwd:root,stdout:"pipe",stderr:"pipe",timeout:15000});
    if(checked.exitCode!==0)throw Error("Universal renderer validation failed: "+checked.stderr.toString().slice(-2048));
    if (cleanup && info) await keepClientFiles(old ?? dest, out, cleanup, record);
    const manifest = join(generation, "manifest.json");
    await writeFile(manifest, JSON.stringify({version:2,base,publicOut,assets})+"\n");
    if (cleanup) {
      // Stage first. Direct output is a two-rename swap, not the default
      // atomic symlink switch. Park the previous tree until both renames pass.
      const manifests = join(store, "direct");
      await realDirectory(manifests);
      const sidecar = join(manifests, encodeURIComponent(publicOut) + ".json");
      const backup = dest + ".yvee-previous-" + id;
      if (info) await rename(dest, backup);
      let published = false;
      try {
        await rename(out, dest);
        published = true;
        await rename(manifest, sidecar);
      } catch (error) {
        try {
          if (published) await rename(dest, out);
          if (info) await rename(backup, dest);
        } catch (restoreError) {
          throw new AggregateError([error, restoreError], "Could not restore client output; inspect " + dest + " and " + backup);
        }
        throw error;
      }
      try {
        if (info) await rm(backup, { recursive: true });
        await rmdir(generation);
      } catch (e) {
        console.warn("Previous client output or staging directory retained:", String(e));
      }
    } else {
      await symlink(relative(dirname(dest),out),link); await rename(link,dest);
    }
  }catch(error){await rm(link,{force:true});await rm(generation,{recursive:true,force:true});throw error;}
  // Only the previously verified, owned generation can be pruned.
  if (old) {
    try { await rm(dirname(old), {recursive:true,force:true}); }
    catch (e) { console.warn("Previous generation retained:", dirname(old), String(e)); }
  }
  return dest;
  } finally {await rmdir(lock);}
}
