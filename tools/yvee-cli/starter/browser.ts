import { BrowserYvee } from "yvee/browser";
import { appId, base, Home, Deep, Lazy } from "./routes";
import "./style.css";
const app = new BrowserYvee({ base, id: appId, history: true });
// Adopt the exact stylesheet URLs from this generation's server-rendered head.
app.head({ css: [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].map(link => link.getAttribute("href")!).filter(Boolean) });
await app.register(Home, Deep, Lazy).mount({ hydrate: true });
