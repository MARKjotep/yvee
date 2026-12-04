// @docs-example source=docs/data.md fence=10 part=main
import { Yvee } from "yvee";
const app = new Yvee({ id: "docs-example" });
// @docs-example-body-start
import { SocketController, socketRoute } from "yvee";

@socketRoute("/chat")
class ChatSocket extends SocketController {
  override open() {
    this.onMessage<{ text: string }>(
      (message) => console.log(message.text),
      { validate: (value): value is { text: string } =>
          typeof value === "object" && value !== null && "text" in value },
    );
  }
}

app.register(ChatSocket);
const controller = app.socket.load("/chat", { signal: app.resources.signal });
controller.sendJson({ text: "hello" });
// @docs-example-body-end

export {};
