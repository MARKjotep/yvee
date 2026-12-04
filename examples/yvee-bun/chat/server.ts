import { Websocket, wss } from "rossa";
import type { wssMessage } from "rossa";
import { chatPath, messageLimit, type ChatMessage } from "./room";

const room = "demo-chat";

@wss(chatPath)
export class ChatSocket extends Websocket<{ sender: string }> {
  override open() {
    this.data.sender = `Guest ${crypto.randomUUID().slice(0, 6)}`;
    this.manager.subscribe(room);
  }

  override message({ json }: wssMessage) {
    if (typeof json.text !== "string") return;
    const value = json.text.trim();
    if (!value || value.length > messageLimit) return;
    this.manager.broadcast([room], { sender: this.data.sender, text: value } satisfies ChatMessage);
  }
}
