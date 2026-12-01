// @docs-example source=docs/rendering.md fence=13 part=main
import { Yvee } from "yvee";
const app = new Yvee({ id: "docs-example" });
async function openRequestService(_signal: AbortSignal) { return { close() {} }; }
const request = new Request("https://example.test/");
const requestData = {};
// @docs-example-body-start
import { Scope } from "yvee";

const renderPage = app.server({
  async dataFactory({ data, signal, onDispose }) {
    const service = await openRequestService(signal);
    onDispose(() => service.close());
    const scopes = Scope.create({ request: { service } });
    return { ...data, scopes }; // Return fresh containers for this request.
  },
});

await renderPage({ url: request.url, data: requestData, signal: request.signal });
// @docs-example-body-end

export {};
