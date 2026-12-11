import { BrowserYvee } from "yvee/browser";
import { base, appId, Deep, Lazy } from "./routes";
import stylesheetHref from "./style.css";
const app = new BrowserYvee({ base, id: appId, history: true });
app.head({ link: [{ rel: "stylesheet", href: stylesheetHref }] });
await app.register(Deep, Lazy).mount({ hydrate: true });
