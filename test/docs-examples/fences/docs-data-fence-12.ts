// @docs-example source=docs/data.md fence=12 part=main
import { Yvee } from "yvee";
const app = new Yvee({ id: "docs-example" });
// @docs-example-body-start
import { eventStreams } from "yvee";

const stream = eventStreams("/events", {
  message: (event) => console.log(event.data),
}, { signal: app.resources.signal });

// Later:
stream.close();
// @docs-example-body-end

export {};
