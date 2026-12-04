import { createAdminApp } from "./admin-app";

const base = new URL(document.baseURI).pathname.replace(/\/$/, "") || "/";
await createAdminApp(base).render();
