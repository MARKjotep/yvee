import { parseNpmPack } from "./npm-pack-json";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium, firefox, webkit } from "@playwright/test";
import { build as viteBuild } from "vite";

const root = resolve(import.meta.dir, "..");
const scratch = await mkdtemp(join(tmpdir(), "yvee-packed-worker-"));
const build = join(scratch, "build"), pack = join(scratch, "pack"), consumer = join(scratch, "consumer"), cache = join(scratch, "cache");
let server: ReturnType<typeof Bun.serve> | undefined;
function run(command: string, args: string[], cwd: string): string {
  const result = spawnSync(command, args, { cwd, encoding: "utf8" });
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.status !== 0) throw new Error(`${command} failed (${result.status}): ${result.stdout}`);
  return result.stdout;
}
try {
  await Promise.all([build, pack, consumer, cache].map(path => mkdir(path)));
  for (const path of ["package.json", "builder.ts", "builder-phases.ts", "tsconfig.json", "tsconfig.build.json", "src", "README.md", "LICENSE", ".npmignore", "tools/yvee-cli"]) await cp(join(root, path), join(build, path), { recursive: true });
  await symlink(join(root, "node_modules"), join(build, "node_modules"), "dir");
  run("bun", ["run", "build"], build);
  const packed = parseNpmPack(run("npm", ["pack", "--offline", "--ignore-scripts", "--json", "--pack-destination", pack, "--cache", cache], build)) as Array<{ filename: string }>;
  await writeFile(join(consumer, "package.json"), '{"name":"worker-fixture","private":true,"type":"module"}');
  run("npm", ["install", "--offline", "--ignore-scripts", "--no-audit", "--no-fund", "--cache", cache, join(pack, packed[0]!.filename)], consumer);
  await writeFile(join(consumer, "ssr.mjs"), `import assert from 'node:assert/strict'; let made=0; const {workerClient}=await import('yvee/worker'); const client=workerClient(()=>{made++; throw Error('factory');}); assert.equal(made,0); await assert.rejects(client.call('count','x')); assert.equal(made,0); client.dispose();`);
  run("bun", ["ssr.mjs"], consumer);
  await writeFile(join(consumer, "worker.ts"), `import {serveWorker} from 'yvee/worker';
serveWorker({count:(s:string)=>s.trim().split(/\\s+/).length, fail:()=>{throw new TypeError('fixture failure')}, delayed:async (s:string)=>{await new Promise(r=>setTimeout(r,150));return s}, transferred:(b:ArrayBuffer)=>b.byteLength, search:async (s:string)=>{if(s==='slow'){postMessage({fixture:'slow'});await new Promise(r=>setTimeout(r,800));return 'stale'}return s.trim().split(/\\s+/).length}, spin:(ms:number)=>{const end=Date.now()+ms;while(Date.now()<end){};return 'done'}, hold:()=>{postMessage({fixture:'entered'}); return new Promise(()=>{})}});`);
  await writeFile(join(consumer, "tsconfig.json"), '{"compilerOptions":{"jsx":"react-jsx","jsxImportSource":"yvee"}}');
  await writeFile(join(consumer, "page.tsx"), `import {Page, route} from 'yvee/browser';
import {State, StateEffect} from 'yvee';
import {workerClient} from 'yvee/worker';
export let makeWorker = () => { throw Error('SSR factory invoked') };
export function configure(factory) { makeWorker = factory; }
export let current;
class Search extends Page {
  constructor() { super(); current=this; this.client=this.resources.own(workerClient(()=>makeWorker())); this.query=State(''); this.results=State(''); this.resources.defer(()=>{if(typeof window !== 'undefined') window.fixtureLifecycle.disposed=true;}); }
  body() { const page=this; return <main><input id="query" on={{ready(){void StateEffect(async (update, input)=>{
    const term=input.trim(); if(!term){if(update.isCurrent()) page.results.value='';return}
    const elapsed=await new Promise(resolve=>{const timer=setTimeout(()=>resolve(true),200);update.signal.addEventListener('abort',()=>{clearTimeout(timer);resolve(false)},{once:true})});
    if(!elapsed || !update.isCurrent()) return;
    try {const result=await page.client.call(term==='hold'?'hold':'search',term,{signal:update.signal}); if(update.isCurrent()){page.results.value=String(result);window.fixtureLifecycle.published++}} catch {window.fixtureLifecycle.rejected=true}
  },[page.query],{scope:page.resources,init:false});},input(event){page.query.value=event.target.value}}}/><p id="results">{this.results}</p><a href="#" id="next-link">Next</a></main>; }
}
class Next extends Page { body(){ return <main id="next">Next page</main>; } }
route('/')(Search); route('/NEXT/')(Next); export {Search,Next};`);
  await writeFile(join(consumer, "render.tsx"), `import assert from 'node:assert/strict'; import {ServerYvee} from 'yvee/server'; import {workerClient} from 'yvee/worker'; import {Search,Next,current,configure} from './page';
let calls=0; configure(()=>{calls++; throw Error('factory');}); const app=new ServerYvee({base:'/catalog',id:'fixture'}); app.register(Search,Next); const html=await app.renderHTML('/catalog/'); assert.match(html,/id="query"/); await assert.rejects(workerClient(()=>{calls++; throw Error('factory')}).call('count','x'),/browser window/); assert.equal(calls,0); console.log(JSON.stringify(html));`);
  const html = JSON.parse(run("bun", ["render.tsx"], consumer).trim().split("\n").at(-1)!);
  const lifecycle = (factory: string, basePath: string) => `import {BrowserYvee} from 'yvee/browser'; import {Search,Next,current,configure} from './page';
const stats=window.fixtureLifecycle={created:0,posted:0,terminated:0,disposed:false,entered:false,slow:false,rejected:false,published:0};
configure(()=>{stats.created++; const worker=${factory}; const post=worker.postMessage.bind(worker), terminate=worker.terminate.bind(worker); worker.postMessage=(...args)=>{stats.posted++; return post(...args)}; worker.terminate=()=>{stats.terminated++; return terminate()}; worker.addEventListener('message',e=>{if(e.data?.fixture==='entered') stats.entered=true;if(e.data?.fixture==='slow') stats.slow=true}); return worker;});
window.ssrNode=document.querySelector('#query');
const mountBase=location.pathname==='/'?'': '${basePath}'; const app=new BrowserYvee({base:mountBase,id:'fixture',history:true}); app.register(Search,Next); const stop=await app.mount({hydrate:true}); window.fixtureLifecycle.stop=stop;
document.querySelector('#next-link').addEventListener('click', e=>{e.preventDefault();app.history.navigate(mountBase+'/NEXT/')});
window.fixtureLifecycle.ready=true;`;
  await writeFile(join(consumer, "vite-lifecycle.ts"), lifecycle('new Worker(new URL("./worker.ts", import.meta.url), {type:"module"})', '/catalog/vite'));
  await writeFile(join(consumer, "bun-lifecycle.ts"), lifecycle('new Worker(new URL("./worker.js", import.meta.url), {type:"module"})', '/catalog/bun'));
  const app = (factory: string) => `import {workerClient} from 'yvee/worker';
let created=0; const client=workerClient(()=>{created++; return ${factory}});
Object.assign(window,{fixture:{client, created:()=>created}});`;
  await writeFile(join(consumer, "vite-app.ts"), app('new Worker(new URL("./worker.ts", import.meta.url), {type:"module"})'));
  await writeFile(join(consumer, "bun-app.ts"), app('new Worker(new URL("./worker.js", import.meta.url), {type:"module"})'));
  await writeFile(join(consumer, "index.html"), html.replace(/<script[^>]*src="[^"]*index\.js"[^>]*><\/script>/g, "").replace("</head>", `<script type="module" src="/vite-app.ts"></script><script type="module" src="/vite-lifecycle.ts"></script></head>`));
  await viteBuild({ root: consumer, base: "/catalog/vite/", configFile: false, build: { outDir: join(consumer, "vite-out"), emptyOutDir: true } });
  const bunWorkerBuild = await Bun.build({
    entrypoints: ["bun-app.ts", "bun-lifecycle.ts", "worker.ts"].map(file => join(consumer, file)),
    outdir: join(consumer, "bun-out"),
    target: "browser",
    format: "esm",
    splitting: true,
    minify: true,
    tsconfig: join(consumer, "tsconfig.json"),
    publicPath: "/catalog/bun/",
  });
  assert.ok(bunWorkerBuild.success, bunWorkerBuild.logs.map(String).join("\n"));
  await writeFile(join(consumer, "bun-out", "index.html"), html.replace(/<script[^>]*src="[^"]*index\.js"[^>]*><\/script>/g, "").replace("</head>", `<script type="module" src="/catalog/bun/bun-app.js"></script><script type="module" src="/catalog/bun/bun-lifecycle.js"></script></head>`));
  server = Bun.serve({hostname:"127.0.0.1",port:0,async fetch(request) {
    const path = new URL(request.url).pathname;
    if(path === "/") return new Response(await readFile(join(consumer,new URL(request.url).searchParams.get("bundler") === "bun" ? "bun-out" : "vite-out","index.html")), {headers:{"content-type":"text/html"}});
    const match = /^\/catalog\/(vite|bun)\/(.*)$/.exec(path);
    if (!match || match[2]!.includes("..")) return new Response("Not found",{status:404});
    try { const file = join(consumer, `${match[1]}-out`, match[2] || "index.html"); return new Response(await readFile(file), {headers:{"content-type":file.endsWith(".html")?"text/html":"text/javascript"}}); } catch { return new Response("Not found",{status:404}); }
  }});
  const base = `http://127.0.0.1:${server.port}`;
  for (const [name, engine] of [["chromium", chromium],["firefox", firefox],["webkit", webkit]] as const) {
    const browser = await engine.launch({headless:true});
    try {
      for (const bundler of ["vite", "bun"]) {
        const context = await browser.newContext();
        try {
          const page = await context.newPage(); page.setDefaultTimeout(10000); page.on("pageerror", error => console.error("Browser error:", error));
          page.on("response", response => { if (response.status() >= 400) console.error("HTTP", response.status(), response.url()); });
          console.log(`Checking ${bundler}, ${name}`);
          await page.goto(`${base}/catalog/${bundler}/`);
          await page.waitForFunction(() => !!(window as any).fixture);
          await page.waitForFunction(() => (window as any).fixtureLifecycle?.ready);
          assert.equal(await page.evaluate(() => (window as any).ssrNode === document.querySelector('#query')), true, "SSR node must be adopted");
          const input = page.locator('#query');
          await input.fill('   '); await page.waitForTimeout(250);
          assert.deepEqual(await page.evaluate(() => [(window as any).fixtureLifecycle.created,(window as any).fixtureLifecycle.posted]), [0,0]);
          await input.fill('one'); await input.fill('one two'); await input.fill('one two three');
          await page.waitForFunction(() => document.querySelector('#results')?.textContent === '3');
          assert.deepEqual(await page.evaluate(() => [(window as any).fixtureLifecycle.created,(window as any).fixtureLifecycle.posted]), [1,1]);
          await input.fill('   '); await page.waitForFunction(() => document.querySelector('#results')?.textContent === '');
          assert.equal(await page.evaluate(() => (window as any).fixtureLifecycle.posted), 1);
          await input.fill('slow'); await page.waitForFunction(() => (window as any).fixtureLifecycle.slow);
          await input.fill('fresh result'); await page.waitForFunction(() => document.querySelector('#results')?.textContent === '2');
          await page.waitForTimeout(900);
          assert.equal(await page.locator('#results').textContent(), '2');
          await input.fill('hold'); await page.waitForFunction(() => (window as any).fixtureLifecycle.entered);
          await page.locator('a').click(); await page.locator('#next').waitFor();
          await page.waitForFunction(() => (window as any).fixtureLifecycle.rejected);
          assert.deepEqual(await page.evaluate(() => {const s=(window as any).fixtureLifecycle; return [s.disposed,s.terminated,s.published]}), [true,1,2]);
          const debouncePage = await context.newPage(); await debouncePage.goto(`${base}/catalog/${bundler}/`);
          await debouncePage.waitForFunction(() => (window as any).fixtureLifecycle?.ready);
          await debouncePage.locator('#query').fill('pending'); await debouncePage.locator('#next-link').click(); await debouncePage.locator('#next').waitFor(); await debouncePage.waitForTimeout(300);
          assert.deepEqual(await debouncePage.evaluate(() => {const s=(window as any).fixtureLifecycle; return [s.created,s.posted,s.disposed]}), [0,0,true]);
          const mountPage = await context.newPage(); await mountPage.goto(`${base}/catalog/${bundler}/`);
          await mountPage.waitForFunction(() => (window as any).fixtureLifecycle?.ready); await mountPage.locator('#query').fill('hold'); await mountPage.waitForFunction(() => (window as any).fixtureLifecycle.entered);
          await mountPage.evaluate(() => (window as any).fixtureLifecycle.stop()); await mountPage.waitForFunction(() => (window as any).fixtureLifecycle.rejected);
          assert.deepEqual(await mountPage.evaluate(() => {const s=(window as any).fixtureLifecycle; return [s.disposed,s.terminated]}), [true,1]);
          {const rootPage=await context.newPage(); await rootPage.goto(`${base}/?bundler=${bundler}`); await rootPage.waitForFunction(() => (window as any).fixtureLifecycle?.ready); await rootPage.locator('#query').fill('root mount'); await rootPage.waitForFunction(() => document.querySelector('#results')?.textContent === '2'); assert.equal(await rootPage.evaluate(() => (window as any).fixtureLifecycle.created),1);}
          const result = await page.evaluate(async () => {
            const {client, created} = (window as any).fixture;
            const initial = created();
            const count = await client.call('count','one two three');
            let failure = ''; try { await client.call('fail', null); } catch (e) { failure = `${(e as Error).name}:${(e as Error).message}`; }
            const controller = new AbortController();
            const stale = client.call('delayed','stale',{signal:controller.signal}).then(()=>false,()=>true); controller.abort();
            const fresh = await client.call('count','one two');
            await new Promise(r=>setTimeout(r,200));
            const buffer = new ArrayBuffer(16); const transferred = client.call('transferred',buffer,{transfer:[buffer]}); const detached = buffer.byteLength;
            const bytes = await transferred;
            let tick = false; setTimeout(()=>{tick=true},20); const spinning=client.call('spin',150); await new Promise(r=>setTimeout(r,60)); const responsive=tick; await spinning;
            const pending=client.call('delayed','dispose').then(()=>false,()=>true); client.dispose();
            const disposed=await pending; const after=await client.call('count','x').then(()=>false,()=>true);
            return {initial,created:created(),count,failure,stale:await stale,fresh,detached,bytes,responsive,disposed,after};
          });
          assert.deepEqual(result,{initial:0,created:1,count:3,failure:"TypeError:fixture failure",stale:true,fresh:2,detached:0,bytes:16,responsive:true,disposed:true,after:true});
          console.log(`Packed dedicated worker: ${bundler}, ${name} ${browser.version()} passed`);
        } finally { await context.close(); }
      }
    } finally { await browser.close(); }
  }
} finally { server?.stop(true); await rm(scratch,{recursive:true,force:true}); }
