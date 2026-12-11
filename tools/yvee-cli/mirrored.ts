import { builtinModules } from "node:module";
import { randomUUID } from "node:crypto";
import { lstat, mkdir, readFile, readlink, realpath, rename, rm, rmdir, symlink, writeFile } from "node:fs/promises";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { buildBrowserGraph } from "./browser-build";

function child(root:string, path:string) { return path.startsWith(root + sep); }
function folder(value:unknown) {
  if(typeof value!=="string" || !/^[\w-]+(?:\/[\w-]+)*$/.test(value) || value.split("/").some(s=>["server","node_modules"].includes(s))) throw Error("Expected an ordinary project-relative directory");
  return value;
}
async function realDirectory(path:string) {
  try { await mkdir(path); } catch(e) { if((e as NodeJS.ErrnoException).code!=="EEXIST")throw e; }
  if(!(await lstat(path)).isDirectory())throw Error("Expected a real directory: "+path);
}
export async function mirrored(root:string, config:Record<string,unknown>, entry:string, tsconfig:string, base:string, external:string[]) {
  const source=join(root,folder(config.sourceRoot??"src")), dest=join(root,folder(config.publicOut??"client"));
  if(await realpath(source)!==source || dirname(entry)!==source || !/^index\.[jt]sx?$/.test(basename(entry)))throw Error("Universal browserEntry must be sourceRoot/index.ts[x] or index.js[x]");
  if(dest===source || child(dest,source) || child(source,dest) || await realpath(dirname(dest))!==dirname(dest))throw Error("Unsafe or overlapping publicOut");
  const store=join(root,".yvee","mirrored");
  await realDirectory(dirname(store)); await realDirectory(store);
  const lock=join(store,"build.lock");
  try{await mkdir(lock);}catch(e){if((e as NodeJS.ErrnoException).code==="EEXIST")throw Error("A mirrored build holds "+lock+"; if it was interrupted, confirm no build is running before removing the empty lock");throw e;}
  try {
  const previous=await readlink(dest).catch(e=>{if(e.code==="ENOENT")return undefined;throw Error("Refusing to replace unmanaged publicOut: "+dest);});
  if(previous!==undefined){
    const old=resolve(dirname(dest),previous);
    if(dirname(dirname(old))!==store || !/^generation-[a-f0-9-]{36}$/.test(basename(dirname(old))) || basename(old)!=="public" || await realpath(old)!==old || JSON.parse(await readFile(join(dirname(old),"manifest.json"),"utf8")).publicOut!==relative(root,dest))throw Error("Refusing to replace unmanaged publicOut");
  }
  const id=randomUUID(), generation=join(store,"generation-"+id), out=join(generation,"public"), link=dest+".yvee-"+id;
  await mkdir(generation); await mkdir(out);
  const prefix=base==="/"?"":base, css=new Map<string,Buffer>(), names=new Set<string>();
  const plugin:Bun.BunPlugin={name:"yvee-universal-sources",setup(builder){
    builder.onResolve({filter:/.*/},({path})=>{
      if(path==="yvee/server" || path==="bun" || path.startsWith("bun:") || path.startsWith("node:") || builtinModules.includes(path))throw Error("Server-only import in universal graph: "+path);
      return undefined;
    });
    builder.onLoad({filter:/.*/,namespace:"file"},async ({path})=>{
      const file=await realpath(path);
      const dependency=child(join(root,"node_modules"),file);
      if(!child(source,file)&&!dependency)throw Error("Universal import outside sourceRoot: "+path);
      if(/(?:^|\/)(?:\.[^/]+|server)(?:\/|$)|\.(?:map|pem|key|sqlite|db)$/i.test(relative(dependency?root:source,file)))throw Error("Private universal input: "+path);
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
      const key=name.normalize("NFC").toLowerCase();
      if(!child(out,resolve(out,name))||names.has(key)||name.split(sep).some(s=>s.startsWith("."))||name.endsWith(".map"))throw Error("Unsafe or conflicting mirrored asset: "+name);
      names.add(key);
      assets[prefix+"/"+name.split(sep).map(encodeURIComponent).join("/")]={file:"public/"+name,immutable,sha256:Bun.CryptoHasher.hash("sha256",bytes,"hex")};
    }
    for(const item of result.outputs)record(relative(out,item.path),new Uint8Array(await item.arrayBuffer()),item.kind==="chunk"&&/-[\w]+\.js$/.test(item.path));
    for(const [name,bytes] of css){record(name,bytes,false);const path=join(out,name);await mkdir(dirname(path),{recursive:true});await writeFile(path,bytes);}
    const checked=Bun.spawnSync([process.execPath,"-e", "const r=(await import(process.argv[1])).default;if(typeof r?.withStatus!=='function')throw Error('Universal default export must implement withStatus({url,signal})');process.exit(0)",pathToFileURL(join(out,"index.js")).href],{cwd:root,stdout:"pipe",stderr:"pipe",timeout:15000});
    if(checked.exitCode!==0)throw Error("Universal renderer validation failed: "+checked.stderr.toString().slice(-2048));
    await writeFile(join(generation,"manifest.json"),JSON.stringify({version:2,base,publicOut:relative(root,dest),assets})+"\n");
    await symlink(relative(dirname(dest),out),link); await rename(link,dest);
  }catch(error){await rm(link,{force:true});await rm(generation,{recursive:true,force:true});throw error;}
  // Only the previously verified, owned generation can be pruned. The new
  // active tree is already published; cleanup failure must never remove it.
  if(previous!==undefined) {
    const old=dirname(resolve(dirname(dest),previous));
    try{await rm(old,{recursive:true});}catch(e){console.warn("Previous generation retained:",old,String(e));}
  }
  return dest;
  } finally {await rmdir(lock);}
}
