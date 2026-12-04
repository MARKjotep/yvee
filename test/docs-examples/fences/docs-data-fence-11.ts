// @docs-example source=docs/data.md fence=11 part=main
import { SocketController } from "yvee";
declare const controller: SocketController;
// @docs-example-body-start
controller.send({ text: "queued until open" });
controller.state.value; // "connecting" | "open" | "closed"
// @docs-example-body-end

export {};
