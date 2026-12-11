import { BrowserYvee } from "yvee/browser";
import { Tasks, appId, base, prefix } from "./routes";
import "./style.css";
const app = new BrowserYvee({ base, id: appId, history: true });
app.head({ css: Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'), x => x.getAttribute("href")!).filter(Boolean) });
await app.register(Tasks).mount({hydrate:true});
const list = document.querySelector<HTMLUListElement>("#task-list")!;
const form = document.querySelector<HTMLFormElement>("#task-form")!;
const title = document.querySelector<HTMLInputElement>("#title")!;
const filter = document.querySelector<HTMLInputElement>("#filter")!;
const notice = document.querySelector<HTMLElement>("#notice")!;
type Task = {id:number; title:string; done:number};
async function json(url:string, options?:RequestInit) {
  const response=await fetch(url,options);
  if (!response.ok) throw new Error("Request failed");
  return response.json();
}
let refreshVersion=0;
async function refresh() {
  const version=++refreshVersion;
  try {
    const tasks:Task[] = await json(prefix + "/api/tasks?q=" + encodeURIComponent(filter.value));
    if(version!==refreshVersion) return;
    list.replaceChildren();
    for(const task of tasks) {
      const li=document.createElement("li"), text=document.createElement("span"), button=document.createElement("button"), link=document.createElement("a");
      text.textContent=task.title; link.href=prefix + "/tasks/" + task.id; link.textContent="Details"; button.textContent=task.done ? "Reopen" : "Complete";
      button.addEventListener("click",async()=>{try {await json(prefix+"/api/tasks/"+task.id,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({done:!task.done})});await refresh()} catch {notice.textContent="Could not update task."}});
      li.append(text," ",button," ",link); list.append(li);
    }
    notice.textContent=tasks.length ? tasks.length + " task(s)" : "No tasks found.";
  } catch {if(version===refreshVersion) notice.textContent="Could not load tasks."}
}
form.addEventListener("submit",async event=>{event.preventDefault();try{await json(prefix+"/api/tasks",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({title:title.value})});title.value="";await refresh()}catch{notice.textContent="Could not add task."}});
filter.addEventListener("input",()=>{void refresh()});
await refresh();
