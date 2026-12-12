#!/usr/bin/env bun
import { assertSplitHost, build } from "./build";
import { createStarter, getVersion, generation, launch, ownership, portNumber, stop } from "./commands";
import { dev } from "./dev";

const help = {
  build: "yvee build [--root <app>] [--base <path>] [--css <file|bundle>] [--prerender]",
  start: "yvee start [<generation> | --generation <path>] [--root <app>] [--port <port>]",
  new: "yvee new <empty-or-new-directory> [--tarball <local-yvee.tgz>]",
  dev: "yvee dev [--root <app>] [--base <path>] [--port <port>] [--css <file|bundle>]",
};
const cssHelp = "--css file (default): copy standalone CSS; imports return URLs for <link href>.\n--css bundle: use Bun’s CSS bundler; link the stylesheets listed in manifest.json.\nOverrides the css setting in yvee.config.json. Use external.browser and external.server there for per-target externals.";
const prerenderHelp = 'Set outputMode: "mirrored-universal" in yvee.config.json for a source-relative client/index.js served by your host.\nSet clientCleanup.keepExact and clientCleanup.keepSuffix for direct client output with selected files retained.\n' + "--prerender: write a static site for the explicitly configured public routes. Set prerender.renderer, prerender.origin, and prerender.routes in yvee.config.json.";
const usage = "Usage (requires Bun):\n  " + Object.values(help).join("\n  ") + "\n\n" + cssHelp + "\n" + prerenderHelp + "\n\nUse --version to print the installed Yvee version.";
function parse(args: string[], allowed: string[], switches: string[] = []) {
  const flags = new Map<string,string>(), positional: string[] = [];
  while (args.length) {
    const k = args.shift()!;
    if (!k.startsWith("-")) { positional.push(k); continue; }
    if (switches.includes(k) && !flags.has(k)) { flags.set(k, "true"); continue; }
    const value = args.shift();
    if (!allowed.includes(k) || !value || value.startsWith("--") || flags.has(k)) throw Error("Invalid, missing or duplicate option " + k);
    flags.set(k, value);
  }
  return { flags, positional };
}
try {
  const [action,...args]=process.argv.slice(2);
  if (action==="--version" && args.length===0) console.log(await getVersion());
  else if (action==="--help" || action==="-h") console.log(usage);
  else if (!action || !Object.hasOwn(help,action)) throw Error(usage);
  else if (args.length===1 && ["-h","--help"].includes(args[0]!)) console.log("Usage: "+help[action as keyof typeof help]+(action==="build"||action==="dev"?"\n\n"+cssHelp:"")+(action==="build"?"\n"+prerenderHelp:""));
  else if (action==="new") {
    const {flags,positional}=parse(args,["--tarball"]);
    if(positional.length!==1)throw Error(help.new);
    console.log(await createStarter(positional[0]!,flags.get("--tarball")));
  } else if (action==="build" || action==="dev") {
    const {flags,positional}=parse(args,action==="dev"?["--root","--base","--port","--css"]:["--root","--base","--css"],action==="build"?["--prerender"]:[]);
    if(positional.length)throw Error(help[action]);
    const app=flags.get("--root")??process.cwd(), base=flags.get("--base"), css=flags.get("--css");
    if(action==="build")console.log(await build(app,base,css,flags.has("--prerender")));
    else { await assertSplitHost(app); await dev(app,base,portNumber(flags.get("--port")),css); }
  } else {
    const {flags,positional}=parse(args,["--root","--port","--generation"]);
    if(positional.length>1||(positional.length&&flags.has("--generation")))throw Error(help.start);
    const root=flags.get("--root")??process.cwd(); await assertSplitHost(root); const target=await generation(root,flags.get("--generation")??positional[0]);
    const child=launch(target,root,portNumber(flags.get("--port")));
    const detach=ownership(()=>{void stop(child);});
    try { process.exitCode=await child.exited; } finally {detach();}
  }
} catch (error) { console.error(error instanceof Error ? error.message : String(error)); process.exitCode=1; }
