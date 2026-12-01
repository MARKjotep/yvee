// @docs-example source=docs/state.md fence=6 part=main
import { Yvee } from "yvee";
const app = new Yvee({ id: "docs-example" });
// @docs-example-body-start
import { eventStreams } from "yvee";

const stop = await app.render();
app.resources.own(eventStreams("/events", {}, { signal: app.resources.signal }));
// Later: stop() or app.dispose().
// @docs-example-body-end

export {};
