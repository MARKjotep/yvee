import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { cp, mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, stat, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium, firefox, webkit, type BrowserType } from "@playwright/test";
import type { Manifest } from "./build";

const input = process.argv[2];
if(!input)throw Error("Usage: bun tools/yvee-cli/packaged-acceptance.ts <exact-tarball>");
const tarball=await realpath(resolve(input)), sha256=(b:Uint8Array)=>createHash("sha256").update(b).digest("hex");
const digest=sha256(await readFile(tarball));if(process.env.YVEE_TARBALL_SHA256)assert.equal(digest,process.env.YVEE_TARBALL_SHA256);
const scratch=await realpath(await mkdtemp(join(tmpdir(),"yvee-packaged-cli-")));
const keep=process.env.YVEE_CLI_KEEP_FIXTURE==="1";
const env={...process.env,npm_config_cache:join(scratch,"npm-cache"),npm_config_update_notifier:"false"};
const engines={chromium,firefox,webkit};
const chosen=(process.env.YVEE_CLI_BROWSERS??"chromium,firefox,webkit").split(",").map(n=> {
  if(!Object.hasOwn(engines,n))throw Error("Unknown browser "+n);return [n,engines[n as keyof typeof engines]] as const;
});
const receipts:Array<Record<string,unknown>>=[];
function exec(exe:string,args:string[],cwd:string,ok=true){
  const r=Bun.spawnSync([exe,...args],{cwd,env,stdout:"pipe",stderr:"pipe"});
  if(ok)assert.equal(r.exitCode,0,r.stderr.toString()+" "+r.stdout.toString());
  else {assert.notEqual(r.exitCode,0);assert.ok(r.stderr.toString().trim());}
  return r.stdout.toString().trim();
}
function add(manager:string,cwd:string){
  if(manager==="npm")exec("npm",["install","--offline","--ignore-scripts","--no-audit","--no-fund","--no-package-lock","--no-save",tarball],cwd);
  else exec(process.execPath,["add","--offline","--ignore-scripts",tarball],cwd);
}
async function eventually<T>(get:()=>Promise<T|undefined>,label:string,ms=15000):Promise<T>{
  const end=Date.now()+ms;let last:unknown;while(Date.now()<end){try{const v=await get();if(v!==undefined)return v;}catch(e){last=e;}await Bun.sleep(50);}
  throw Error(label+" timed out"+(last?": "+String(last):""));
}
function spawn(exe:string,args:string[],cwd:string){
  const p=Bun.spawn([exe,...args],{cwd,env,stdout:"pipe",stderr:"pipe"});
  const logs={out:"",err:""};
  async function collect(stream:ReadableStream<Uint8Array>,key:keyof typeof logs){const dec=new TextDecoder();for await(const v of stream)logs[key]+=dec.decode(v,{stream:true});}
  const drained=Promise.all([collect(p.stdout,"out"),collect(p.stderr,"err")]);
  return {p,logs, async ready(){return eventually(async()=>{if(p.exitCode!==null)throw Error(logs.err+logs.out);const m=/Listening on (http:\/\/[^\s]+)\s/.exec(logs.out);return m?new URL(m[1]!).origin:undefined;},"startup: "+exe);},
    async stop(){if(p.exitCode===null)p.kill("SIGTERM");const hard=setTimeout(()=>{if(p.exitCode===null)p.kill("SIGKILL");},5000);try{await p.exited;await drained;}finally{clearTimeout(hard);}}};
}
async function browserProof(engine:BrowserType,origin:string,manifest:Manifest,watchLazyRequest=true){
  const browser=await engine.launch();
  try{
    const page=await browser.newPage(),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));
    const base=manifest.base==="/"?"":manifest.base;
    let release!:()=>void;const gate=new Promise<void>(r=>{release=r;});
    await page.route(origin+manifest.browserEntry,async route=>{await gate;await route.continue();});
    await page.goto(origin+base+"/deep/item",{waitUntil:"commit"});
    const button=page.getByRole("button",{name:"Count: 0"});
    try{await button.waitFor();await button.evaluate(el=>{(window as any).__originalButton=el;});}finally{release();}
    await page.locator('body[data-yvee-ready="true"]').waitFor();assert.ok(await button.evaluate(el=>(window as any).__originalButton===el));
    await button.click();await page.getByRole("button",{name:"Count: 1"}).waitFor();
    assert.equal(await page.locator(".starter").evaluate(el=>getComputedStyle(el).color),"rgb(21, 72, 108)");
    assert.equal(await page.locator(".starter").evaluate(el=>getComputedStyle(el).getPropertyValue("--extra-cli-css").trim()),"verified");
    const downloads:string[]=[];page.on("response",r=>{if(r.ok())downloads.push(new URL(r.url()).pathname);});
    await page.getByRole("link",{name:"Lazy route"}).click();await page.getByRole("heading",{name:"Lazy view ready"}).waitFor();
    assert.equal(new URL(page.url()).pathname,base+"/lazy");if(watchLazyRequest)assert.ok(downloads.some(u=>u!==manifest.browserEntry&&u.endsWith(".js")&&Object.hasOwn(manifest.assets,u)));
    assert.deepEqual(errors,[]);return browser.version();
  }finally{await browser.close();}
}
async function development(exe:string,app:string){
  const free=Bun.serve({hostname:"127.0.0.1",port:0,fetch:()=>new Response()});const port=free.port!;free.stop(true);
  const s=spawn(exe,["dev","--root",app,"--base","/portal","--css","bundle","--port",String(port)],scratch);
  const file=join(app,"routes.tsx"),original=await readFile(file,"utf8");const serverFile=join(app,"server.ts"),serverSource=await readFile(serverFile,"utf8");const url="http://127.0.0.1:"+port+"/portal/deep/item";
  const contains=async(needle:string)=>eventually(async()=>{const r=await fetch(url);return r.ok&&(await r.text()).includes(needle)?true:undefined;},"dev "+needle);
  try{
    await s.ready();await contains("Deep link");
    const devHTML=await (await fetch(url)).text();
    assert.match(devHTML,/<link[^>]*href="[^"]+\.css"/);
    assert.ok(!devHTML.includes("/assets/css/"), "dev must pass bundle mode through");
    await writeFile(file,original.replace("Deep link","T900 valid change"));await contains("T900 valid change");
    await writeFile(file,'import "./missing-t900-dev-module";\n'+original);
    await eventually(async()=>s.logs.err.includes("missing-t900-dev-module")?true:undefined,"expected failed rebuild");
    await contains("T900 valid change");
    // Repair the compiler failure, then break only server runtime startup. Bundling succeeds.
    await writeFile(file,original.replace("Deep link","T900 before startup failure"));await contains("T900 before startup failure");
    await writeFile(serverFile,'throw Error("T900 intentional early server exit");\n'+serverSource);
    await eventually(async()=>s.logs.out.includes("[yvee dev] restored ")?true:undefined,"runtime rollback");
    assert.ok(s.logs.err.includes("server exited during startup"));await contains("T900 before startup failure");
    await writeFile(serverFile,serverSource);
    await writeFile(file,original.replace("Deep link","T900 recovered"));await contains("T900 recovered");
    await Bun.sleep(750);const starts=(s.logs.out.match(/\[yvee dev\] started /g)??[]).length;assert.ok(starts>=4&&starts<=5,"unexpected restart count: "+starts);
    assert.ok(!s.logs.err.includes("server exited:"),"intentional restarts were reported as failures");
    await s.stop();
    await writeFile(serverFile,'throw Error("T900 initial runtime failure");\n'+serverSource);
    const initial=spawn(exe,["dev","--root",app,"--port",String(port)],scratch);
    try {const code=await eventually(async()=>initial.p.exitCode??undefined,"initial server failure");assert.notEqual(code,0);assert.ok(initial.logs.err.includes("server exited during startup"));}
    finally {await initial.stop();}
    return {initial:true,rebuilt:true,failedEditKeptLastGood:true,earlyRuntimeFailureRestoredPriorGeneration:true,initialRuntimeFailureNonzero:true,recovered:true,starts};
  }finally{await s.stop();await writeFile(file,original);await writeFile(serverFile,serverSource);}
}
async function externalProof(bin:string,sandbox:string) {
  const probe=join(sandbox,"externals");
  const modules=join(probe,"node_modules");
  await mkdir(modules,{recursive:true});
  for (const [name,marker] of [["browser-addon","BROWSER_ADDON_MARKER"],["server-addon","SERVER_ADDON_MARKER"]]) {
    const pkg=join(modules,name!);
    await mkdir(pkg);
    await writeFile(join(pkg,"package.json"),JSON.stringify({name, type:"module", main:"index.js"}));
    await writeFile(join(pkg,"index.js"),"export default "+JSON.stringify(marker)+";\n");
  }
  const contents='import browser from "browser-addon"; import server from "server-addon"; console.log(browser,server);';
  await writeFile(join(probe,"browser.ts"),contents);
  await writeFile(join(probe,"server.ts"),contents);
  await writeFile(join(probe,"tsconfig.json"),"{}");
  const config={browserEntry:"browser.ts",serverEntry:"server.ts",external:{browser:["browser-addon"],server:["server-addon"]}};
  const configFile=join(probe,"yvee.config.json");
  await writeFile(configFile,JSON.stringify(config));
  const output=exec(bin,["build","--root",probe],sandbox);
  const m:Manifest=JSON.parse(await readFile(join(output,"manifest.json"),"utf8"));
  const browser=await readFile(join(output,m.assets[m.browserEntry]!.file),"utf8");
  const server=await readFile(join(output,m.serverEntry),"utf8");
  assert.match(browser,/from\s*["']browser-addon["']/);
  assert.ok(browser.includes("SERVER_ADDON_MARKER")&&!browser.includes("BROWSER_ADDON_MARKER"));
  assert.match(server,/from\s*["']server-addon["']/);
  assert.ok(server.includes("BROWSER_ADDON_MARKER")&&!server.includes("SERVER_ADDON_MARKER"));
  assert.match(exec(process.execPath,[join(output,m.serverEntry)],sandbox),/BROWSER_ADDON_MARKER SERVER_ADDON_MARKER/);
  await writeFile(configFile,JSON.stringify({...config,external:{browser:"browser-addon"}}));
  exec(bin,["build","--root",probe],sandbox,false);
  await writeFile(configFile,JSON.stringify({...config,external:{edge:["browser-addon"]}}));
  exec(bin,["build","--root",probe],sandbox,false);
  return {browserExternal:true,serverExternal:true,dependencyResolvesFromGeneration:true,badConfigRejected:true};
}

async function mirroredProof(bin:string,sandbox:string,linked=false) {
  const app=join(sandbox,linked?"mirror-linked":"mirror"), src=join(app,"src"), page=join(src,"pages","deep");
  await mkdir(page,{recursive:true});
  await writeFile(join(app,"tsconfig.json"),"{}");
  await writeFile(join(app,"yvee.config.json"),JSON.stringify({outputMode:"mirrored-universal",browserEntry:"src/index.ts"}));
  await mkdir(join(app,"node_modules"));
  const installed=join(sandbox,"tools/node_modules/yvee"), dependency=join(app,"node_modules/yvee");
  if(linked)await symlink(await realpath(installed),dependency,"dir");
  else await cp(installed,dependency,{recursive:true});
  const entry=join(src,"index.ts");
  const source='import {Yvee} from "yvee";import {Deep} from "./pages/deep/page.route";import css from "./base.css";const base=__YVEE_BASE__;const app=new Yvee({id:"proof",base,client:(base==="/"? "":base)+"/index.js"});app.head({link:[{rel:"stylesheet",href:css}]});app.register(Deep);export default app.render({hydrate:true});';
  await writeFile(entry,source);
  await writeFile(join(src,"base.css"),"body{margin:0}");
  await writeFile(join(page,"deep.css"),".deep{color:red}");
  await writeFile(join(page,"page.route.tsx"),'import {Page,route} from "yvee/browser";import css from "./deep.css";export class Deep extends Page {head(){return {link:[{rel:"stylesheet",href:css}]}}body(){return import("./page.view")}}route("/nested/deep")(Deep)');
  await writeFile(join(page,"page.view.tsx"),'export default function Deep(){return <main class="deep">Nested route proof</main>}');
  const build=(base:string,ok=true)=>exec(bin,["build","--root",app,"--base",base],sandbox,ok);
  for(const base of ["/","/portal"]){
    const client=build(base), prefix=base==="/"?"":base;
    assert.equal(await readFile(join(client,"pages/deep/deep.css"),"utf8"),".deep{color:red}");
    const check=exec(process.execPath,["-e",'if(typeof document!=="undefined")throw Error();const {default:app}=await import("./client/index.js");const result=await app.withStatus({url:process.argv[1],signal:new AbortController().signal});if(result.status!==200)throw Error(String(result.status));console.log(result.html)',"https://test"+prefix+"/nested/deep"],app);
    assert.ok(check.includes("Nested route proof"));
    for(const name of ["/base.css","/pages/deep/deep.css"])assert.ok(check.includes('href="'+prefix+name+'"'));
    const manifest=JSON.parse(await readFile(join(await realpath(client),"../manifest.json"),"utf8"));
    assert.equal(manifest.assets[prefix+"/base.css"].immutable,false);
    assert.equal(manifest.assets[prefix+"/index.js"].immutable,false);
    assert.ok(Object.keys(manifest.assets).some(k=>k.startsWith(prefix+"/pages/deep/page.view-")&&manifest.assets[k].immutable));
  }
  const target=await realpath(join(app,"client"));
  await writeFile(entry,"export default {}"); build("/",false);
  assert.equal(await realpath(join(app,"client")),target);
  assert.equal((await readdir(join(app,".yvee/mirrored"))).length,1);
  await mkdir(join(app,"server"));await writeFile(join(app,"server/private.ts"),"export default 'private'");
  await writeFile(entry,'import secret from "../server/private"; console.log(secret);'+source);build("/",false);
  const direct = join(app, "client"), settings = join(app, "yvee.config.json");
  const directConfig = {outputMode:"mirrored-universal",browserEntry:"src/index.ts",
    clientCleanup:{keepExact:["CNAME"],keepSuffix:[".html"]}};
  const manifest = join(app, ".yvee/mirrored/direct/client.json");
  await writeFile(entry, source);
  // Reject dangerous destinations before any client swap, even on case-sensitive hosts.
  const nested = join(app, "ui/src/index.ts");
  await mkdir(join(app, "ui/src"), {recursive:true});
  const minimal = "export default { withStatus() {} }";
  await writeFile(nested, minimal);
  for (const overrides of [
    ...["", ".", "..", app, null, "src", "SRC", "SrC/output", "ＳＲＣ", "SeRvEr", "assets/SeRvEr", "NoDe_MoDuLeS"].map(publicOut => ({publicOut})),
    {sourceRoot:null}, {sourceRoot:"ui/src", browserEntry:"ui/src/index.ts", publicOut:"UI"},
  ]) {
    await writeFile(settings, JSON.stringify({...directConfig, ...overrides}));
    build("/", false);
    assert.equal(await realpath(direct), target);
    assert.equal(await readFile(entry, "utf8"), source);
    assert.equal(await readFile(nested, "utf8"), minimal);
    assert.equal(await readFile(join(app, "server/private.ts"), "utf8"), "export default 'private'");
  }
  await writeFile(settings, JSON.stringify(directConfig));
  // Migrate the existing CLI-managed symlink to a real output directory.
  await writeFile(join(direct, "CNAME"), "portfolio.example");
  build("/");
  assert.equal(await realpath(direct),direct);
  assert.equal(await readFile(join(direct,"CNAME"),"utf8"),"portfolio.example");
  await assert.rejects(stat(target), {code:"ENOENT"});
  // Rebuild a populated regular directory. Preserve nested matching basenames
  // without retaining case mismatches, substring matches or stale assets.
  await mkdir(join(direct,"old"));
  await writeFile(join(direct,"old/preserved.html"),"<!doctype html>");
  await writeFile(join(direct,"old/stale.js"),"stale");
  await writeFile(join(direct,"old/readme.HTML"),"case mismatch");
  await writeFile(join(direct,"myCNAME"),"not an exact match");
  build("/portal");
  assert.deepEqual(await readdir(join(direct,"old")),["preserved.html"]);
  await assert.rejects(stat(join(direct,"myCNAME")),{code:"ENOENT"});
  const sidecar = await readFile(manifest,"utf8"), assets = JSON.parse(sidecar).assets;
  assert.equal(assets["/portal/old/preserved.html"].file,"old/preserved.html");
  assert.equal(assets["/portal/old/preserved.html"].sha256,sha256(await readFile(join(direct,"old/preserved.html"))));
  assert.equal(assets["/portal/old/preserved.html"].immutable,false);
  assert.equal(assets["/portal/index.js"].file,"index.js");
  // A failed renderer, collision or invalid matcher must leave output intact.
  const before = await readFile(join(direct,"index.js"),"utf8");
  await writeFile(entry,"export default {}");
  build("/",false);
  await writeFile(entry,source);
  for(const keepExact of [["index.js"],["../CNAME"],["*"],["CNAME","CNAME"]]){
    await writeFile(settings,JSON.stringify({...directConfig,clientCleanup:{keepExact}}));
    build("/",false);
  }
  assert.equal(await readFile(join(direct,"index.js"),"utf8"),before);
  assert.equal(await readFile(manifest,"utf8"),sidecar);
  assert.equal(await readFile(join(direct,"CNAME"),"utf8"),"portfolio.example");
  await writeFile(settings, JSON.stringify({outputMode:"mirrored-universal",browserEntry:"src/index.ts"}));
  build("/",false); // Still refuse unmanaged real output without explicit opt-in.
  await writeFile(settings,JSON.stringify(directConfig));
  // Simulate a normal filesystem error at sidecar publication, after the
  // directory rename, and check that the last complete client is restored.
  await rename(manifest,manifest+".backup");
  await mkdir(manifest);
  try {
    build("/",false);
    assert.equal(await readFile(join(direct,"index.js"),"utf8"),before);
    assert.deepEqual(await readdir(join(direct,"old")),["preserved.html"]);
    assert.ok(!(await readdir(app)).some(name=>name.startsWith("client.yvee-previous-")));
  } finally {
    await rm(manifest,{recursive:true});
    await rename(manifest+".backup",manifest);
  }
  return {mounts:["/","/portal"],lazyChunk:true,atomicRollback:true,oneGeneration:true,privateImportRejected:true,unsafeOutputsRejected:true,directCleanup:true,directRollback:true};
}

async function prerenderProof(bin:string,app:string,sandbox:string){
  const configPath=join(app,"yvee.config.json"), baseline=await readFile(configPath,"utf8");
  const config=JSON.parse(baseline);
  const routeConfig={renderer:"render-static.ts",origin:"https://example.test",routes:["/","/deep/item","/lazy"]};
  await writeFile(join(app,"render-static.ts"), `
import { ServerYvee } from "yvee/server";
import { appId, Home, Deep, Lazy } from "./routes";
export default async ({ url, manifest }: { url: string, manifest: { base: string, browserEntry: string, stylesheets: string[] } }) => {
  if (new URL(url).origin !== "https://example.test") throw Error("Prerender must use configured origin");
  const app = new ServerYvee({ base: manifest.base, id: appId, client: manifest.browserEntry });
  app.head({ css: manifest.stylesheets });
  return app.register(Home, Deep, Lazy).server().withStatus({ url });
};
`);
  const configure=async (prerender:typeof routeConfig)=>writeFile(configPath,JSON.stringify({...config,prerender}));
  const checks=[];
  try {
    await configure(routeConfig);
    const ordinary=exec(bin,["build","--root",app],sandbox);
    await assert.rejects(stat(join(ordinary,"static")),{code:"ENOENT"});
    for(const [base,cssMode] of [["/","file"],["/portal","bundle"]]) {
      const directory=exec(bin,["build","--root",app,"--base",base!,"--css",cssMode!,"--prerender"],sandbox);
      const m:Manifest=JSON.parse(await readFile(join(directory,"manifest.json"),"utf8"));
      const prefix=base==="/"?"":base!;
      const expected={
        [prefix+"/"]:(prefix ? prefix.slice(1)+"/" : "")+"index.html",
        [prefix+"/deep/item"]:(prefix ? prefix.slice(1)+"/" : "")+"deep/item/index.html",
        [prefix+"/lazy"]:(prefix ? prefix.slice(1)+"/" : "")+"lazy/index.html",
      };
      assert.deepEqual(m.prerender,{directory:"static",routes:Object.entries(expected).map(([pathname,file])=>({pathname,file}))});
      await assert.rejects(stat(join(directory,".prerender-runtime")),{code:"ENOENT"});
      // Mount the actual exported tree as an origin root, with no application SSR server.
      const files=new Map(Object.entries(expected));
      for(const key of Object.keys(m.assets)) {
        const name=key.slice(1).split("/").map(decodeURIComponent).join("/");
        assert.equal(sha256(await readFile(join(directory,"static",name))),m.assets[key]!.sha256);
        files.set(key,name);
      }
      const host=Bun.serve({hostname:"127.0.0.1",port:0,fetch(request){
        const pathname=new URL(request.url).pathname;
        const entry=files.get(pathname);
        return entry ? new Response(Bun.file(join(directory,"static",entry))) : new Response(null,{status:404});
      }});
      try {
        const origin=host.url.origin;
        const index=await fetch(origin+prefix+"/");
        assert.equal(index.status,200);assert.match(await index.text(),/Yvee starter/);
        assert.equal((await fetch(origin+prefix+"/unlisted")).status,404);
        const version=await browserProof(chromium,origin,m,false);
        checks.push({base,cssMode,browser:version,staticHTML:3,hydration:true});
      }finally {host.stop(true);}
    }
    const builds=join(app,".yvee","builds");
    const good=(await readdir(builds)).sort();
    for(const route of ["/:id","/../other","/assets/cache","/deep/item?preview","/deep/item#intro"]) {
      await configure({...routeConfig,routes:[route]});
      exec(bin,["build","--root",app,"--prerender"],sandbox,false);
    }
    await configure({...routeConfig,routes:["/","/"]});
    exec(bin,["build","--root",app,"--prerender"],sandbox,false);
    await configure({...routeConfig,routes:["/","/not-found"]});
    exec(bin,["build","--root",app,"--prerender"],sandbox,false);
    assert.deepEqual((await readdir(builds)).sort(),good,"invalid prerender builds cannot replace or expose a generation");
    return {checks,optIn:true,invalidRouteAndNon200Refused:true};
  }finally{await writeFile(configPath,baseline);}
}

try{
  const npm=exec("npm",["--version"],scratch),node=exec("node",["--version"],scratch);
  for(const manager of ["npm","bun"]){
    const sandbox=join(scratch,manager);await mkdir(sandbox);const used=join(sandbox,"tools");await mkdir(used);await writeFile(join(used,"package.json"),'{"private":true}');
    add(manager,used);
    const bin=join(used,"node_modules",".bin","yvee"), installed=await realpath(join(used,"node_modules/yvee"));
    assert.equal(await realpath(bin),join(installed,"tools/yvee-cli/cli.ts"));assert.ok((await stat(bin)).mode&0o111);
    const version=exec(bin,["--version"],sandbox);assert.equal(version,JSON.parse(await readFile(join(installed,"package.json"),"utf8")).version);
    for(const cmd of ["build","start","new","dev"]){
      const help=exec(bin,[cmd,"--help"],sandbox);assert.match(help,new RegExp("yvee "+cmd));
      if(cmd==="build"||cmd==="dev"){assert.match(help,/--css <file\|bundle>/);assert.match(help,/file \(default\)/);assert.match(help,/external\.browser/);}
      if(cmd==="build")assert.match(help,/--prerender/);
    }
    receipts.push({manager,mirrored:await mirroredProof(bin,sandbox),mirroredLinked:await mirroredProof(bin,sandbox,true)});
    receipts.push({manager,externals:await externalProof(bin,sandbox)});
    exec(bin,["invalid"],sandbox,false);exec(bin,["start","--port","-1"],sandbox,false);exec(bin,["start","--root",sandbox],sandbox,false);
    const nonempty=join(sandbox,"occupied");await mkdir(nonempty);await writeFile(join(nonempty,".keep"),"original");exec(bin,["new",nonempty],sandbox,false);
    assert.deepEqual(await readdir(nonempty),[".keep"]);assert.equal(await readFile(join(nonempty,".keep"),"utf8"),"original");
    const empty=join(sandbox,"empty");await mkdir(empty);const link=join(sandbox,"empty-link");await symlink(empty,link,"dir");exec(bin,["new",link],sandbox,false);assert.equal((await readdir(empty)).length,0);
    const defaultApp=join(sandbox,"registry-default");
    exec(bin,["new",defaultApp],sandbox);
    assert.equal(JSON.parse(await readFile(join(defaultApp,"package.json"),"utf8")).dependencies.yvee,version);
    const app=manager==="npm"?empty:join(sandbox,"fresh");assert.equal(exec(bin,["new",app,"--tarball",tarball],sandbox),app);
    const pkg=JSON.parse(await readFile(join(app,"package.json"),"utf8"));assert.equal(pkg.dependencies.yvee,"file:"+tarball);
    // No registry access or package.json edits: consume the exact archive selected when scaffolding.
    if(manager==="npm")exec("npm",["install","--offline","--ignore-scripts","--no-audit","--no-fund","--no-package-lock"],app);
    else exec(process.execPath,["install","--offline","--ignore-scripts"],app);
    const cli=join(app,"node_modules",".bin","yvee");assert.ok((await realpath(cli)).startsWith(join(app,"node_modules","yvee")+"/"));
    const cssSource=join(app,"extra.css");
    const rawCSS="/* keep in file mode */\n.starter { --extra-cli-css: verified; }\n";
    await writeFile(cssSource,rawCSS);
    const browserEntry=join(app,"browser.ts");
    await writeFile(browserEntry,'import "./extra.css";\n'+await readFile(browserEntry,"utf8"));
    const configPath=join(app,"yvee.config.json"),configText=await readFile(configPath,"utf8");
    const config=JSON.parse(configText);
    assert.equal(config.$schema,"./node_modules/yvee/tools/yvee-cli/yvee.config.schema.json");
    const schema=JSON.parse(await readFile(resolve(app,config.$schema),"utf8"));
    assert.deepEqual(schema.properties.outputMode.enum,["split","mirrored-universal"]);
    assert.deepEqual(schema.properties.css.enum,["file","bundle"]);
    assert.equal(schema.then.properties.css.const,"file");
    assert.equal(schema.then.properties.serverEntry,false);
    for (const key of ["sourceRoot", "publicOut"]) {
      const spec = schema.properties[key];
      const allowed = (s:string) => new RegExp(spec.pattern).test(s) && !new RegExp(spec.not.pattern).test(s);
      for (const path of [".", "../src", "/client", "ＳＲＣ", "SeRvEr", "app/Node_Modules/sub"]) assert.ok(!allowed(path));
      assert.ok(allowed("server-assets/client"));
    }
    await writeFile(configPath,JSON.stringify({...config,css:"bundle"}));
    for (const [flags,mode] of [[[],"bundle"],[["--css","file"],"file"]] as [string[],string][]) {
      const generation=exec(cli,["build","--root",app,...flags],sandbox);
      assert.equal(JSON.parse(await readFile(join(generation,"manifest.json"),"utf8")).cssMode,mode);
    }
    await writeFile(configPath,configText);
    exec(cli,["build","--root",app,"--css","invalid"],sandbox,false);
    for(const cssMode of ["file","bundle"]){
      for(const base of ["/","/portal"]){
      const args=["build","--root",app,"--base",base,...(cssMode==="bundle"?["--css","bundle"]:[])];
      const gen=exec(cli,args,sandbox);
      const m:Manifest=JSON.parse(await readFile(join(gen,"manifest.json"),"utf8"));
      assert.equal(m.base,base);assert.equal(m.cssMode,cssMode);
      assert.equal(m.stylesheets.length,cssMode==="file"?2:1);
      if(cssMode==="file"){
        const href=m.stylesheets.find(url=>url.endsWith("/extra.css"))!;
        assert.ok(href);assert.equal(await readFile(join(gen,m.assets[href]!.file),"utf8"),rawCSS);
      }
      const old=await readFile(join(gen,m.serverEntry)); const next=exec(cli,args,sandbox);
      assert.equal(await readFile(join(next,"manifest.json"),"utf8"),await readFile(join(gen,"manifest.json"),"utf8"));assert.equal(sha256(await readFile(join(next,m.serverEntry))),sha256(old));
      exec(cli,["build","--root",app,"--base","/bad?mount"],sandbox,false);
      const child=spawn(cli,["start",gen,"--port","0"],scratch);
      try{
        const origin=await child.ready(),prefix=base==="/"?"":base;
        const main=await fetch(origin+prefix+"/");assert.equal(main.status,200);assert.match(await main.text(),/Yvee starter/);
        const html=await (await fetch(origin+prefix+"/deep/item")).text();assert.ok(html.includes(m.browserEntry));assert.match(html,/Deep link/);
        assert.equal((await fetch(origin+prefix+"/assets/unknown.js")).status,404);
        assert.equal((await fetch(origin+prefix+"/manifest.json")).status,404);
        for(const [url,asset] of Object.entries(m.assets)){
          const head=await fetch(origin+url,{method:"HEAD"});assert.equal(head.status,200);assert.match(head.headers.get("cache-control")??"",/immutable/);
          assert.equal(sha256(new Uint8Array(await (await fetch(origin+url)).arrayBuffer())),asset.sha256);
        }
        for(const [name,engine] of chosen){const v=await browserProof(engine,origin,m);receipts.push({manager,version,base,cssMode,browser:name,browserVersion:v,ssr:true,adoptedSSRButton:true,interaction:true,appliedCSS:true,lazyChunk:true});}
      }finally{await child.stop();}
      if(base==="/portal"&&cssMode==="file"){
        // Default start locates the most recent completed build. The explicit selection above remains available for rollback.
        const latest=spawn(cli,["start","--root",app,"--port","0"],scratch);
        try{const origin=await latest.ready();assert.equal((await fetch(origin+"/portal/deep/item")).status,200);}finally{await latest.stop();}
        const invalid=join(sandbox,"tampered");await cp(gen,invalid,{recursive:true});
        const manifestPath=join(invalid,"manifest.json"), raw=await readFile(manifestPath,"utf8");
        const alias="/portal/workers/alias.js";
        const stable=structuredClone(m);stable.assets[alias]={...m.assets[m.browserEntry]!,immutable:false};
        await writeFile(manifestPath,JSON.stringify(stable));
        const stableServer=spawn(cli,["start","--generation",invalid,"--port","0"],scratch);
        try {const ori=await stableServer.ready(),res=await fetch(ori+alias);assert.equal(res.status,200);assert.equal(res.headers.get("cache-control"),"no-cache");} finally {await stableServer.stop();}
        let rejected=0;
        async function mustReject(modify:(manifest:any)=>void) {
          const corrupt=JSON.parse(raw);modify(corrupt);await writeFile(manifestPath,JSON.stringify(corrupt));
          const attempt=spawn(cli,["start",invalid,"--port","0"],scratch);
          try {const code=await eventually(async()=>attempt.p.exitCode??undefined,"rejecting invalid manifest",2500);assert.notEqual(code,0);assert.ok(attempt.logs.err.trim());assert.ok(!attempt.logs.out.includes("Listening on "));rejected++;}
          finally {await attempt.stop();}
        }
        await mustReject(v=>v.base="/portal/");await mustReject(v=>v.base="portal");await mustReject(v=>v.assets[v.browserEntry].file="");
        await mustReject(v=>delete v.assets[v.browserEntry].immutable);await mustReject(v=>v.assets[v.browserEntry].immutable="false");
        for(const key of ["/other/alias.js","/portals/file.js","/portal/asset.js?debug","/portal/asset.js#part","/portal//asset.js","/portal/%zz.js","/portal/../asset.js"]) {
          await mustReject(v=>v.assets[key]=v.assets[v.browserEntry]);
        }
        await writeFile(manifestPath,raw);await writeFile(join(invalid,m.assets[m.browserEntry]!.file),"not the built bytes");
        exec(cli,["start",invalid,"--port","0"],scratch,false);
        receipts.push({manager,manifestSchemaNegativeCases:rejected,stableMountedAlias:true,artifactTamperRejected:true});
      }
    }
    }
    receipts.push({manager,prerender:await prerenderProof(cli,app,sandbox)});
    if(manager==="bun")receipts.push({manager,dev:await development(cli,app)});
  }
  const evidence={bun:Bun.version,node,npm,sha256:digest,receipts};await writeFile(join(scratch,"proof.json"),JSON.stringify(evidence,null,2)+"\n");
  console.log(JSON.stringify(evidence));if(keep)console.log("Evidence: "+join(scratch,"proof.json"));
}finally{if(!keep)await rm(scratch,{recursive:true,force:true});else console.log("Fixture: "+scratch);}
