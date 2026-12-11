import { watch } from "node:fs";
import { realpath } from "node:fs/promises";
import { build } from "./build";
import { generation, launch, ownership, stop, type Host } from "./commands";

type Target = Awaited<ReturnType<typeof generation>>;
const startupWatchMs = 400;

/** Rebuild-and-restart only. An early-exit watch is not an application readiness probe. */
export async function dev(app:string,base?:string,port?:string,css?:string):Promise<void> {
  const root=await realpath(app);
  let host:Host|undefined, lastGood:Target|undefined, timer:ReturnType<typeof setTimeout>|undefined;
  let running=false,dirty=false,closing=false;
  let done!:()=>void;const ended=new Promise<void>(resolve=>{done=resolve});
  const info=(msg:string)=>console.log("[yvee dev] "+msg);
  const fail=(error:unknown)=>console.error("[yvee dev] "+(error instanceof Error?error.message:String(error)));
  async function startChecked(target:Target):Promise<boolean> {
    if(closing)return false;
    const child=launch(target,root,port);host=child;
    let alarm:ReturnType<typeof setTimeout>|undefined;
    let code:number|undefined;
    try {
      code=await Promise.race([child.exited,new Promise<undefined>(resolve=>{alarm=setTimeout(()=>resolve(undefined),startupWatchMs);})]);
    } finally {clearTimeout(alarm);}
    if(closing)return false;
    if(code!==undefined||child.exitCode!==null){
      host=undefined;
      throw Error("server exited during startup ("+(code??child.exitCode)+"): "+target.path);
    }
    void child.exited.then(exit=>{if(!closing&&host===child&&exit!==0)fail("server exited: "+exit);});
    return true;
  }
  async function rebuild() {
    let target:Target;
    try {target=await generation(root,await build(root,base,css));}
    catch(error){fail(error);if(!lastGood){process.exitCode=1;close();}return;}
    if(closing)return;
    const previous=host;host=undefined;await stop(previous);
    if(closing)return;
    try {
      if(await startChecked(target)){lastGood=target;info("started "+target.path);}
    }catch(error){
      fail(error);
      if(lastGood&&!closing){
        try {if(await startChecked(lastGood)){info("restored "+lastGood.path);return;}}catch(rollbackError){fail(rollbackError);}
      }
      if(!closing){process.exitCode=1;close();}
    }
  }
  async function reconcile(){
    if(running||closing)return;
    running=true;
    try{while(dirty&&!closing){dirty=false;await rebuild();}}
    finally{running=false;if(closing)done();}
  }
  const watcher=watch(root,{recursive:true},(_event,name)=>{
    if(name && String(name).split(/[\\/]/).some(part=>part===".yvee"||part===".git"||part==="node_modules"))return;
    clearTimeout(timer);timer=setTimeout(()=>{dirty=true;void reconcile();},120);
  });
  function close(){if(closing)return;closing=true;clearTimeout(timer);watcher.close();if(!running)done();}
  const detach=ownership(close);
  watcher.on("error",err=>{fail(err);process.exitCode=1;close();});
  try{dirty=true;await reconcile();await ended;}finally{detach();await stop(host);}
}
