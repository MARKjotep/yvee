import { createFullStackApp } from "./full-stack-app";

const base = new URL(document.baseURI).pathname.replace(/\/$/, "") || "/";
await createFullStackApp(base).render();
