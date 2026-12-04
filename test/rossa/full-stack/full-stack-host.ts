import { createGuard, csrf, Methods, Rossa, route, use, Websocket, wss, type ctx, type wssMessage } from "rossa";
import { createFullStackApp } from "./full-stack-app";

export function createFullStackHost(base: string, client?: string) {
  const prefix = base === "/" ? "" : base;
  const render = createFullStackApp(base).server();
  const lifecycle = { streamCancels: 0, socketCloses: 0, saves: 0, mints: 0 };

  class Document extends Methods {
    async get({ req }: ctx) {
      const nonce = crypto.randomUUID();
      const socketProtocol = req.url.protocol === "https:" ? "wss:" : "ws:";
      const { html, status } = await render.withStatus({
        url: req.request.url,
        signal: req.request.signal,
        data: { label: req.url.searchParams.get("label") ?? "Dashboard" },
        nonce,
      });
      return new Response(html, {
        status,
        headers: {
          "content-type": "text/html; charset=utf-8",
          "content-security-policy": `default-src 'self'; script-src 'nonce-${nonce}'; connect-src 'self' ${socketProtocol}//${req.url.host}`,
        },
      });
    }
  }

  @route("/")
  class Home extends Document {}

  @route("/second")
  class Second extends Document {}

  @route("/fixture.js")
  class Client extends Methods {
    get() {
      return new Response(client, {
        status: client === undefined ? 404 : 200,
        headers: { "content-type": "text/javascript; charset=utf-8" },
      });
    }
  }

  @route("/csrf")
  class Token extends Methods {
    get(context: ctx) {
      lifecycle.mints += 1;
      const { token } = csrf.issue(context, { path: prefix || "/" });
      return context.res.header({ "cache-control": "no-store" }).json({ csrfToken: token });
    }
  }

  @route("/save")
  @use(csrf({ mode: "double-submit", bodyField: "csrfToken" }))
  class Save extends Methods {
    async post({ req, res }: ctx) {
      const data = await req.json<{ text?: string }>();
      lifecycle.saves += 1;
      return res.json({ text: data?.text });
    }
  }

  @route("/save-form")
  @use(csrf({ mode: "double-submit" }))
  class SaveForm extends Methods {
    async post({ req, res }: ctx) {
      const fields = await req.form();
      return res.json({ text: fields.get("text") });
    }
  }

  @route("/observations")
  class Observations extends Methods {
    get({ res }: ctx) { return res.json(lifecycle); }
  }

  @route("/events/:kind")
  class Events extends Methods {
    get({ res }: ctx) { return res.header({ "x-fixture": "ordinary" }).text("ordinary GET"); }

    head(context: ctx) { return this.get(context); }

    event({ req, res, params }: ctx) {
      switch (params.kind) {
        case "generator":
          return res.event.asyncStream(async function* () {
            yield { sequence: 1 };
            yield "complete";
          });
        case "interval":
          return res.event.eStream((previous?: number) => {
            const sequence = (previous ?? 0) + 1;
            if (sequence > 2) return { data: "unused", end: true };
            return { event: "tick", id: sequence, retry: 2_000, data: { sequence }, fn: () => sequence };
          }, { interval: 1_000 });
        case "reconnect":
          return res.event.readableStream(controller => {
            const last = req.header("last-event-id");
            if (last === "1") {
              controller.enqueue(Buffer.from("id: 2\nevent: update\ndata: resumed\n\n"));
              return;
            }
            controller.enqueue(Buffer.from("retry: 20\nid: 1\nevent: update\ndata: initial\n\n"));
            controller.close();
          }, () => { lifecycle.streamCancels += 1; });
        default:
          return res.null(404);
      }
    }
  }

  @wss("/ws/:room")
  class Room extends Websocket {
    override open() { this.send = JSON.stringify({ text: "connected" }); }

    override message({ json }: wssMessage) {
      if (typeof json.text === "string") this.send = JSON.stringify({ text: json.text });
    }

    override onClose() { lifecycle.socketCloses += 1; }
  }

  const host = new Rossa({ basePath: prefix, Encoding: "br" });
  host.register(Home, Second, Client, Token, Save, SaveForm, Observations, Events);
  host.registerWSS(Room);
  host.use(createGuard(async ({ req, res }, next) => {
    const origin = req.header("origin");
    if (req.isWSS && origin && origin !== req.url.origin) return res.null(403);
    return next();
  }, { id: "test-socket-origin" })());

  return { host, lifecycle };
}
