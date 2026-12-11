import { openPilotDatabase } from "./database";
import { ServerYvee } from "yvee/server";
import { Tasks, appId, base, prefix } from "./routes";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
type Manifest={version:number;base:string;browserEntry:string;stylesheets:string[];assets:Record<string,{file:string;immutable:boolean}>};
const root=new URL("../",import.meta.url);
const manifest:Manifest=await Bun.file(new URL("manifest.json",root)).json();
if(manifest.version!==1 || manifest.base!==base) throw Error("Invalid manifest");
if(!process.env.YVEE_PILOT_DB) throw Error("YVEE_PILOT_DB must name a disposable SQLite database");
const db=openPilotDatabase(resolve(process.env.YVEE_PILOT_DB));
const app=new ServerYvee({base,id:appId,client:manifest.browserEntry});
app.head({css:manifest.stylesheets});
const render=app.register(Tasks).server();
const server=Bun.serve({hostname:"127.0.0.1",port:Number(process.env.PORT??0),async fetch(request){
  const start=performance.now(); let status=500; const url=new URL(request.url); const path=url.pathname;
  try {
    let response:Response;
    if(Object.hasOwn(manifest.assets,path)){
      const asset=manifest.assets[path]!;
      response=new Response(Bun.file(fileURLToPath(new URL(asset.file,root))),{headers:{"cache-control":asset.immutable?"public, max-age=31536000, immutable":"no-cache"}});
    } else if(path===prefix+"/healthz" && request.method==="GET") {
      db.query("SELECT 1").get(); response=Response.json({ok:true});
    } else if(path===prefix+"/api/tasks" && request.method==="GET") {
      const q=(url.searchParams.get("q")??"").slice(0,160);
      response=Response.json(db.query("SELECT id,title,done FROM tasks WHERE instr(lower(title),lower(?)) > 0 OR ? = '' ORDER BY id DESC").all(q,q));
    } else if((path===prefix+"/api/tasks" && request.method==="POST") || (new RegExp("^"+prefix+"/api/tasks/[1-9][0-9]*$").test(path) && request.method==="PATCH")) {
      const origin=request.headers.get("origin");
      if(origin && origin!==url.origin) response=Response.json({error:"Invalid origin"},{status:403});
      else if(!request.headers.get("content-type")?.startsWith("application/json")) response=Response.json({error:"JSON required"},{status:415});
      else {
        let body:any; try { body=await request.json() } catch {body=null}
        if(request.method==="POST"){
          const t=typeof body?.title==="string"?body.title.trim():"";
          if(!t || t.length>160) response=Response.json({error:"Invalid title"},{status:400});
          else {const info=db.query("INSERT INTO tasks(title) VALUES (?)").run(t); response=Response.json({id:Number(info.lastInsertRowid)},{status:201});}
        } else if(typeof body?.done!=="boolean") response=Response.json({error:"Invalid status"},{status:400});
        else {const id=Number(path.slice(path.lastIndexOf("/")+1));const info=db.query("UPDATE tasks SET done=? WHERE id=?").run(body.done?1:0,id);response=info.changes?Response.json({ok:true}):Response.json({error:"Not found"},{status:404});}
      }
    } else if(path.startsWith(prefix+"/api/") || path.startsWith(prefix+"/assets/") || (prefix && path!==prefix && !path.startsWith(prefix+"/"))) {
      response=new Response("Not found",{status:404,headers:{"cache-control":"no-store"}});
    } else if(request.method!=="GET" && request.method!=="HEAD") {
      response=new Response("Method not allowed",{status:405});
    } else {
      const result=await render.withStatus({url:request.url,signal:request.signal});
      response=new Response(request.method==="HEAD"?null:result.html,{status:result.status,headers:{"content-type":"text/html; charset=utf-8"}});
    }
    status=response.status; return response;
  } catch { return new Response("Internal server error",{status:500}); }
  finally { console.log(JSON.stringify({kind:"request",method:request.method,status,durationMs:Math.round((performance.now()-start)*100)/100})); }
}});
console.log("PILOT_READY "+server.url);
