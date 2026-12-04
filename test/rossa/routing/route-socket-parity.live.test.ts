import { describe, expect, it } from "bun:test";
import { Methods, Rossa, Websocket, route as httpRoute, wss, type ctx } from "rossa";
import { Page } from "../../../src/yvee/pages/page";
import { RouteBook } from "../../../src/yvee/routing/routes";

const enabled = process.env.YVEE_ROSSA_SOCKET_LIVE === "1";
const timeoutMs = 4_000;

type Evidence = {
  route: string;
  params: Record<string, string>;
  hasOwnProto: boolean;
  ordinaryParamPrototype: boolean;
};

abstract class CapturingSocket extends Websocket {
  abstract readonly routeId: string;
  private routeParams: Record<string, string> = {};
  private hasOwnProto = false;
  private ordinaryParamPrototype = false;

  override capacityTopics(context: ctx) {
    this.routeParams = Object.fromEntries(Object.entries(context.params));
    this.hasOwnProto = Object.hasOwn(context.params, "__proto__");
    this.ordinaryParamPrototype = Object.getPrototypeOf(context.params) === Object.prototype;
    return super.capacityTopics(context);
  }

  override open() {
    this.send = JSON.stringify({
      route: this.routeId,
      params: this.routeParams,
      hasOwnProto: this.hasOwnProto,
      ordinaryParamPrototype: this.ordinaryParamPrototype,
    });
  }
}

@wss("/socket/:id")
class ParameterSocket extends CapturingSocket {
  readonly routeId = "parameter";
}

@wss("/socket/fixed")
class LiteralSocket extends CapturingSocket {
  readonly routeId = "literal";
}

@wss("/socket/:__proto__/:id")
class ProtoParameterSocket extends CapturingSocket {
  readonly routeId = "proto";
}

@wss("/literal/fixed")
class IsolatedLiteralSocket extends CapturingSocket {
  readonly routeId = "literal";
}

@httpRoute("/socket/:id")
class SharedHTTPRoute extends Methods {
  get() { return new Response("HTTP route"); }
}

class ParameterPage extends Page {}
class LiteralPage extends Page {}
class ParameterSocketPage extends Page {}
class LiteralSocketPage extends Page {}
class ProtoSocketPage extends Page {}

function wait<T>(promise: Promise<T>, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${label}.`)), timeoutMs);
    promise.then(value => { clearTimeout(timer); resolve(value); }, error => { clearTimeout(timer); reject(error); });
  });
}

async function readSocket(url: string): Promise<{ socket: WebSocket; message: Evidence }> {
  const socket = new WebSocket(url);
  try {
    const message = await wait(new Promise<Evidence>((resolve, reject) => {
      socket.addEventListener("message", event => {
        try { resolve(JSON.parse(String(event.data)) as Evidence); }
        catch (error) { reject(error); }
      }, { once: true });
      socket.addEventListener("error", () => reject(new Error("WebSocket handshake failed.")), { once: true });
    }), "WebSocket open message");
    return { socket, message };
  } catch (error) {
    await closeSocket(socket);
    throw error;
  }
}

async function expectNoUpgrade(url: string) {
  const socket = new WebSocket(url);
  let opened = false;
  const result = await wait(new Promise<"failed" | "opened">(resolve => {
    socket.addEventListener("open", () => { opened = true; resolve("opened"); }, { once: true });
    socket.addEventListener("error", () => resolve("failed"), { once: true });
    socket.addEventListener("close", () => resolve("failed"), { once: true });
  }), "WebSocket rejection");
  if (socket.readyState !== WebSocket.CLOSED) {
    const closed = wait(new Promise<void>(resolve => socket.addEventListener("close", () => resolve(), { once: true })), "rejected WebSocket close");
    socket.close();
    await closed;
  }
  expect(result).toBe("failed");
  expect(opened).toBe(false);
}

async function closeSocket(socket: WebSocket) {
  if (socket.readyState === WebSocket.CLOSED) return;
  const closed = wait(new Promise<void>(resolve => socket.addEventListener("close", () => resolve(), { once: true })), "WebSocket close");
  socket.close(1000, "route parity test complete");
  await closed;
}

for (const base of ["/", "/journal"] as const) {
  describe(`live Rossa and Yvee WebSocket route parity at ${base}`, () => {
    it.skipIf(!enabled)("compares upgrade route identity and raw captures with Yvee RouteBook", async () => {
      const host = new Rossa({ basePath: base === "/" ? "" : base });
      host.register(SharedHTTPRoute);
      host.registerWSS(ParameterSocket, LiteralSocket, ProtoParameterSocket, IsolatedLiteralSocket);
      const server = await host.start({ hostname: "127.0.0.1", port: 0 });
      const routes = new RouteBook(base);
      routes.add("/socket/:id", ParameterPage, "page");
      routes.add("/socket/:id", ParameterSocketPage, "socket");
      routes.add("/socket/:__proto__/:id", ProtoSocketPage, "socket");
      routes.add("/socket/fixed", LiteralPage, "page");
      routes.add("/socket/fixed", LiteralSocketPage, "socket");
      routes.add("/literal/fixed", LiteralPage, "page");
      routes.add("/literal/fixed", LiteralSocketPage, "socket");
      const basePath = base === "/" ? "" : base;
      const wsURL = (suffix: string) => `ws://127.0.0.1:${server.port}${basePath}${suffix}`;
      const matches = [
        { path: "/socket/alpha", routeId: "parameter", params: { id: "alpha" } },
        { path: "/socket/A%2fb", routeId: "parameter", params: { id: "A%2fb" } },
        { path: "/socket/A%ZZ", routeId: "parameter", params: { id: "A%ZZ" } },
        { path: "/socket/fixed", routeId: "parameter", params: { id: "fixed" } },
        { path: "/socket/A%2fb/control", routeId: "proto", params: Object.fromEntries([["__proto__", "A%2fb"], ["id", "control"]]) },
        { path: "/literal/fixed", routeId: "literal", params: {} },
        { path: "/socket/alpha/", routeId: "parameter", params: { id: "alpha" } },
        { path: "/socket/alpha//", routeId: "parameter", params: { id: "alpha" } },
      ];
      const openSockets: WebSocket[] = [];

      try {
        for (const item of matches) {
          const match = routes.find(`${basePath}${item.path}`, "socket");
          const expectedController = item.routeId === "literal"
            ? LiteralSocketPage
            : item.routeId === "proto" ? ProtoSocketPage : ParameterSocketPage;
          expect(match?.entry.controller).toBe(expectedController);
          const { socket, message } = await readSocket(wsURL(item.path));
          openSockets.push(socket);
          expect(message).toEqual({
            route: item.routeId,
            params: item.params,
            hasOwnProto: item.routeId === "proto",
            ordinaryParamPrototype: true,
          });
          expect(message.route).toBe(item.routeId);
          expect(message.params).toEqual(match!.params);
        }

        for (const path of ["/socket/alpha///", "/socket//alpha", "/Socket/alpha", "/missing/alpha"]) {
          expect(routes.find(`${basePath}${path}`, "socket")).toBeUndefined();
          await expectNoUpgrade(wsURL(path));
        }
      } finally {
        try {
          const closed = await Promise.allSettled(openSockets.map(closeSocket));
          const failure = closed.find(result => result.status === "rejected");
          if (failure?.status === "rejected") throw failure.reason;
        } finally {
          await server.stop(true);
        }
      }
    });
  });
}
