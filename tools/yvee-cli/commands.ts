import { constants } from "node:fs";
import { copyFile, lstat, mkdir, readFile, readdir, realpath, stat, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { canonicalPublicUrl, normalizedBase, type Manifest } from "./build";

export async function getVersion(): Promise<string> {
  return (await Bun.file(new URL("../../package.json",import.meta.url)).json()).version;
}
export function portNumber(value: string|undefined): string|undefined {
  if(value===undefined)return undefined;
  if(!/^\d{1,5}$/.test(value)||Number(value)>65535)throw Error("Port must be an integer from 0 to 65535");
  return String(Number(value));
}
export async function createStarter(name:string,tarball?:string):Promise<string> {
  const dest=resolve(name);
  let dependency=await getVersion();
  if(tarball!==undefined){
    const source=await realpath(resolve(tarball));
    if(!source.endsWith(".tgz")||!(await stat(source)).isFile())throw Error("--tarball must name a local .tgz file");
    dependency="file:"+source;
  }
  await mkdir(dirname(dest),{recursive:true});
  try { await mkdir(dest); }
  catch(e) {
    if ((e as NodeJS.ErrnoException).code!=="EEXIST")throw e;
    if (!(await lstat(dest)).isDirectory() || (await readdir(dest)).length) throw Error("Destination must be a new or empty directory: "+dest);
  }
  const template=join(import.meta.dir,"starter");
  // Exclusive creation matters even after the emptiness check: never replace a file.
  for(const f of await readdir(template,{withFileTypes:true})) {
    if(!f.isFile())throw Error("Unexpected starter template: "+f.name);
    await copyFile(join(template,f.name),join(dest,f.name),constants.COPYFILE_EXCL);
  }
  const slug=basename(dest).toLowerCase().replace(/[^a-z0-9-]+/g,"-").replace(/^-+|-+$/g,"")||"yvee-app";
  const pkg={ name:slug==="yvee"?"yvee-app":slug, private:true,type:"module",scripts:{dev:"yvee dev",build:"yvee build",start:"yvee start"},dependencies:{yvee:dependency} };
  await writeFile(join(dest,"package.json"),JSON.stringify(pkg,null,2)+"\n",{flag:"wx"});
  await writeFile(join(dest,".gitignore"),"node_modules/\n.yvee/\n",{flag:"wx"});
  return dest;
}
async function contained(root:string, path:unknown, prefix:string):Promise<string> {
  if(typeof path!=="string"||!path.startsWith(prefix+"/")||isAbsolute(path)||path.split(/[\\/]/).some(segment=>!segment||segment==="."||segment===".."))throw Error("Invalid "+prefix+" file in manifest");
  const full=await realpath(join(root,path)), rel=relative(join(root,prefix),full);
  if(!rel||rel===".."||rel.startsWith(".."+sep)||isAbsolute(rel)||!(await stat(full)).isFile())throw Error("Invalid "+prefix+" file in generation: "+path);
  return full;
}
export async function generation(root:string,specified?:string):Promise<{path:string;entry:string}> {
  let path:string;
  if(specified!==undefined){if(!specified.trim())throw Error("Generation path must not be empty");path=await realpath(resolve(specified));}
  else {
    const dir=join(await realpath(root),".yvee","builds");
    let dirs;
    try {dirs=await readdir(dir,{withFileTypes:true});} catch(e){if((e as NodeJS.ErrnoException).code==="ENOENT")throw Error("No completed generation; run yvee build first");throw e;}
    const complete=await Promise.all(dirs.filter(f=>f.isDirectory()&&f.name.startsWith("generation-")).map(async f=>({path:join(dir,f.name),time:(await stat(join(dir,f.name))).mtimeMs})));
    complete.sort((a,b)=>b.time-a.time||b.path.localeCompare(a.path));
    if(!complete[0])throw Error("No completed generation; run yvee build first");
    path=complete[0].path;
  }
  if(basename(path).startsWith(".staging-"))throw Error("Refusing to launch a staged generation");
  const mf=join(path,"manifest.json");
  if(!(await lstat(mf)).isFile())throw Error("Missing generation manifest");
  const m:Manifest=JSON.parse(await readFile(mf,"utf8"));
  if(!m||m.version!==1||typeof m.base!=="string"||normalizedBase(m.base)!==m.base||!m.assets||typeof m.assets!=="object"||Array.isArray(m.assets)||
    typeof m.browserEntry!=="string"||!Object.hasOwn(m.assets,m.browserEntry)||!Array.isArray(m.stylesheets)||
    m.stylesheets.some(u=>typeof u!=="string"||!Object.hasOwn(m.assets,u)))throw Error("Invalid or unsupported generation manifest");
  const entry=await contained(path,m.serverEntry,"server");
  for(const [url,asset] of Object.entries(m.assets)){
    if(!canonicalPublicUrl(url,m.base)||!asset||typeof asset!=="object"||Array.isArray(asset)||typeof asset.file!=="string"||!asset.file.trim()||
      typeof asset.immutable!=="boolean"||typeof asset.sha256!=="string")throw Error("Invalid public asset in manifest: "+url);
    const file=await contained(path,asset.file,"public");
    if(!/^[0-9a-f]{64}$/.test(asset.sha256)||new Bun.CryptoHasher("sha256").update(await Bun.file(file).arrayBuffer()).digest("hex")!==asset.sha256)throw Error("Public artifact digest mismatch: "+asset.file);
  }
  return {path,entry};
}
export function launch(target:{entry:string}, cwd:string,port?:string) {
  return Bun.spawn([process.execPath,target.entry],{cwd:resolve(cwd),env:{...process.env,...(port===undefined?{}:{PORT:port})},stdin:"inherit",stdout:"inherit",stderr:"inherit"});
}
export type Host=ReturnType<typeof launch>;
export async function stop(host:Host|undefined):Promise<void> {
  if(!host||host.exitCode!==null)return;
  host.kill("SIGTERM");const hard=setTimeout(()=>{if(host.exitCode===null)host.kill("SIGKILL");},3000);
  try{await host.exited;}finally{clearTimeout(hard);}
}
export function ownership(handler:()=>void) {process.on("SIGINT",handler);process.on("SIGTERM",handler);return()=>{process.off("SIGINT",handler);process.off("SIGTERM",handler);};}
