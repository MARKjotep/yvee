// @docs-example source=docs/scopes.md fence=4 part=main
import { Yvee } from "yvee";
const app = new Yvee({ id: "docs-example" });
async function openRequestService(_signal: AbortSignal) { return { close() {} }; }
// @docs-example-body-start
import { Scope } from "yvee";

const renderPage = app.server({
  async dataFactory({ data, signal, onDispose }) {
    const service = await openRequestService(signal);
    onDispose(() => service.close());
    const scopes = Scope.create({ request: { service } });
    return { ...data, scopes }; // Fresh containers for this request.
  },
});
// @docs-example-body-end

export {};
