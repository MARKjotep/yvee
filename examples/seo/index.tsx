import { createSeoApp } from "./create-app";

const app = createSeoApp();

// In a browser this hydrates the SSR document; in the server bundle it exports
// the callable renderer used by the Rossa host.
export default app.render({});
export { app };
