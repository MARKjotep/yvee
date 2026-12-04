import {
  eventStreams, Page, readCookie, requestForm, requestJSON, route, session,
  SocketController, socketRoute, Yvee,
} from "../../../src/yvee";
import { State } from "../../../src/index";

type FixtureData = { label?: string };
type Echo = { text: string };

function isEcho(value: unknown): value is Echo {
  return typeof value === "object" && value !== null && "text" in value && typeof value.text === "string";
}

export function createFullStackApp(base: string) {
  const prefix = base === "/" ? "" : base;
  const app = new Yvee<FixtureData>({ id: "rossa-suite", base, client: `${prefix}/fixture.js` });

  @socketRoute("/ws/:room")
  class EchoSocket extends SocketController {}

  @route("/")
  class Dashboard extends Page<FixtureData> {
    override body() {
      const count = State(0);
      const result = State("idle");
      const formResult = State("idle");
      const savedDraft = session.versioned("rossa-fixture-draft", {
        version: 1,
        validate: (value): value is string => typeof value === "string",
        fallback: () => "",
      });
      const streamStatus = State("idle");
      const socketStatus = State("idle");
      let streamRequest: AbortController | undefined;
      let socketRequest: AbortController | undefined;

      this.resources.defer(() => {
        streamRequest?.abort();
        socketRequest?.abort();
      });

      return (
        <main>
          <h1>{this.data.label ?? "Dashboard"}</h1>
          <label>Draft <input id="draft" value="initial" /></label>
          <button id="count" type="button" on={{ click: () => { count.value += 1; } }}>{count}</button>
          <button id="save" type="button" on={{ async click() {
            try {
              const value = await requestJSON(`${prefix}/save`, {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ text: "saved in browser" }),
                csrf: { endpoint: `${prefix}/csrf` },
                validate: isEcho,
              });
              result.value = value.text;
            } catch (error) {
              result.value = String(error);
            }
          } }}>Save</button>
          <output id="save-status">{result}</output>
          <form on={{ async submit(event) {
            event.preventDefault();
            const form = event.currentTarget;
            if (!(form instanceof HTMLFormElement)) return;
            const body = new FormData(form);
            body.set("csrf_token", readCookie("csrf_token") ?? "");
            const response = await requestForm(`${prefix}/save-form`, {
              body,
              csrf: { endpoint: false },
              validate: isEcho,
            });
            if (!response.ok || !response.data) {
              formResult.value = `failed:${response.status}`;
              return;
            }
            savedDraft.set(response.data.text);
            formResult.value = `saved:${response.data.text}`;
          } }}>
            <label>Note <input name="text" required /></label>
            <button type="submit">Submit note</button>
          </form>
          <button type="button" on={{ click: () => { formResult.value = `loaded:${savedDraft.get()}`; } }}>Load saved note</button>
          <output id="form-status">{formResult}</output>
          <button id="listen" type="button" on={{ click() {
            streamRequest?.abort();
            streamRequest = new AbortController();
            eventStreams(`${prefix}/events/reconnect`, {
              update: (event: MessageEvent<string>) => {
                const entry = `${event.lastEventId}:${event.data}`;
                streamStatus.value = streamStatus.value === "idle" ? entry : `${streamStatus.value},${entry}`;
              },
            }, { signal: streamRequest.signal });
          } }}>Listen</button>
          <output id="stream-status">{streamStatus}</output>
          <button id="socket" type="button" on={{ click() {
            socketRequest?.abort();
            socketRequest = new AbortController();
            const socket = app.socket.load(`${prefix}/ws/browser`, { signal: socketRequest.signal });
            socket.onMessage<Echo>(value => {
              const entry = `${socket.params.room}:${value.text}`;
              socketStatus.value = socketStatus.value === "idle" ? entry : `${socketStatus.value},${entry}`;
            }, { validate: isEcho });
            socket.send({ text: "first" });
            socket.send({ text: "second" });
          } }}>Connect</button>
          <output id="socket-status">{socketStatus}</output>
          <a href={`${prefix}/second`}>Second page</a>
        </main>
      );
    }
  }

  @route("/second")
  class SecondPage extends Page {
    override body() { return <main><h1>Second page</h1></main>; }
  }

  app.register(Dashboard, SecondPage, EchoSocket);
  return app;
}
