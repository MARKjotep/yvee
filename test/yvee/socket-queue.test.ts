import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { SocketController, SocketHub } from "../../src/yvee/platform/websocket";
import { RouteBook } from "../../src/yvee/routing/routes";

class FakeSocket extends EventTarget {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;
  static all: FakeSocket[] = [];
  readyState = FakeSocket.CONNECTING;
  sent: string[] = [];
  closed = 0;
  constructor(readonly url: string | URL) { super(); FakeSocket.all.push(this); }
  close() {
    this.closed++;
    this.readyState = FakeSocket.CLOSED;
    this.dispatchEvent(new Event("close"));
  }
  send(data: string) { this.sent.push(data); }
  open() {
    this.readyState = FakeSocket.OPEN;
    this.dispatchEvent(new Event("open"));
  }
}

const names = ["WebSocket", "location"] as const;
const originals = names.map((name) => Object.getOwnPropertyDescriptor(globalThis, name));

beforeEach(() => {
  FakeSocket.all = [];
  Object.assign(globalThis, { WebSocket: FakeSocket, location: new URL("https://example.com/base") });
});

afterEach(() => {
  for (const [index, name] of names.entries()) {
    const descriptor = originals[index];
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else Reflect.deleteProperty(globalThis, name);
  }
});

function hub() {
  const routes = new RouteBook();
  routes.add("/chat/:id", SocketController, "socket");
  return new SocketHub({ routes });
}

function frames(socket: FakeSocket | undefined) {
  return socket?.sent.map((frame) => JSON.parse(frame)) ?? [];
}

describe("SocketController.send queueing", () => {
  it("queues frames before the socket opens and flushes them in order", () => {
    const sockets = hub();
    const controller = sockets.load("/chat/1");

    expect(controller.state.value).toBe("connecting");
    controller.send({ n: 1 });
    controller.send({ n: 2 });
    expect(FakeSocket.all[0]!.sent).toEqual([]);

    FakeSocket.all[0]!.open();

    expect(controller.state.value).toBe("open");
    expect(frames(FakeSocket.all[0])).toEqual([{ n: 1 }, { n: 2 }]);
    sockets.closeAll();
  });

  it("sends immediately while open and keeps sendJson fire-and-forget", () => {
    const sockets = hub();
    const controller = sockets.load("/chat/1");
    controller.sendJson({ dropped: true });
    expect(FakeSocket.all[0]!.sent).toEqual([]);

    FakeSocket.all[0]!.open();
    controller.send({ n: 1 });
    controller.sendJson({ n: 2 });

    expect(frames(FakeSocket.all[0])).toEqual([{ n: 1 }, { n: 2 }]);
    sockets.closeAll();
  });

  it("flushes queued frames exactly once after a retry reconnect", async () => {
    const sockets = hub();
    const controller = sockets.load("/chat/1", { retry: { attempts: 1, delay: 0 } });

    controller.send({ n: 1 });
    controller.send({ n: 2 });
    FakeSocket.all[0]!.close();
    expect(controller.state.value).toBe("closed");

    await Bun.sleep(5);
    expect(FakeSocket.all).toHaveLength(2);
    expect(controller.state.value).toBe("connecting");
    controller.send({ n: 3 });

    FakeSocket.all[1]!.open();
    expect(frames(FakeSocket.all[1])).toEqual([{ n: 1 }, { n: 2 }, { n: 3 }]);
    expect(FakeSocket.all[0]!.sent).toEqual([]);

    controller.send({ n: 4 });
    expect(frames(FakeSocket.all[1])).toEqual([{ n: 1 }, { n: 2 }, { n: 3 }, { n: 4 }]);

    sockets.unload("/chat/1");
    expect(controller.state.value).toBe("closed");
    expect(() => controller.send({ after: "dispose" })).not.toThrow();
    expect(frames(FakeSocket.all[1])).toEqual([{ n: 1 }, { n: 2 }, { n: 3 }, { n: 4 }]);
    sockets.closeAll();
  });

  it("delivers frames sent from the open hook before previously queued frames", () => {
    const routes = new RouteBook();
    class JoinSocket extends SocketController {
      override open() { this.sendJson({ join: true }); }
    }
    routes.add("/chat/:id", JoinSocket, "socket");
    const sockets = new SocketHub({ routes });
    const controller = sockets.load("/chat/1");

    controller.send({ n: 1 });
    FakeSocket.all[0]!.open();

    expect(frames(FakeSocket.all[0])).toEqual([{ join: true }, { n: 1 }]);
    sockets.closeAll();
  });

  it("transitions connecting, open, closed, connecting, open, closed", async () => {
    const sockets = hub();
    const controller = sockets.load("/chat/1", { retry: { attempts: 1, delay: 0 } });
    const states: string[] = [];
    (controller.state as unknown as EventTarget).addEventListener("updated", (event) => {
      states.push((event as CustomEvent<string>).detail);
    });

    FakeSocket.all[0]!.open();
    FakeSocket.all[0]!.close();
    await Bun.sleep(5);
    FakeSocket.all[1]!.open();
    sockets.unload("/chat/1");
    await Bun.sleep(5);

    expect(states).toEqual(["open", "closed", "connecting", "open", "closed"]);
    expect(controller.state.value).toBe("closed");
    sockets.closeAll();
  });

  it("clears queued frames on dispose without delivering or throwing", () => {
    const sockets = hub();
    const controller = sockets.load("/chat/1");
    controller.send({ stale: 1 });
    controller.send({ stale: 2 });

    expect(() => sockets.unload("/chat/1")).not.toThrow();
    expect(controller.state.value).toBe("closed");
    expect(() => controller.send({ stale: 3 })).not.toThrow();

    const reloaded = sockets.load("/chat/1");
    expect(reloaded).not.toBe(controller);
    FakeSocket.all[1]!.open();
    expect(FakeSocket.all[1]!.sent).toEqual([]);
    expect(controller.connection).toBe(FakeSocket.all[0] as unknown as WebSocket);
    sockets.closeAll();
  });
});


describe("SocketHub retry lifecycle", () => {
  it("exhausts two consecutive retries and releases the terminal controller", async () => {
    const sockets = hub();
    const first = sockets.load("/chat/1", { retry: { attempts: 2, delay: 0 } });
    expect(sockets.load("/chat/1")).toBe(first);
    FakeSocket.all[0]!.close();
    await Bun.sleep(5);
    FakeSocket.all[1]!.close();
    await Bun.sleep(5);
    FakeSocket.all[2]!.close();
    await Bun.sleep(5);
    expect(FakeSocket.all).toHaveLength(3);
    expect(sockets.load("/chat/1")).not.toBe(first);
    sockets.closeAll();
  });

  it("restores the retry budget after an open", async () => {
    const sockets = hub();
    const controller = sockets.load("/chat/1", { retry: { attempts: 1, delay: 0 } });
    FakeSocket.all[0]!.close();
    await Bun.sleep(5);
    FakeSocket.all[1]!.open();
    FakeSocket.all[1]!.close();
    await Bun.sleep(5);
    expect(FakeSocket.all).toHaveLength(3);
    expect(sockets.load("/chat/1")).toBe(controller);
    sockets.closeAll();
  });

  it("passes the close event and upcoming retry number to the predicate", async () => {
    const sockets = hub();
    const calls: Array<[number, number]> = [];
    const controller = sockets.load("/chat/1", { retry: { attempts: 2, delay: 0,
      shouldRetry: (event, number) => { calls.push([event.code, number]); return event.code !== 1008; },
    } });
    const event = new Event("close") as CloseEvent;
    Object.defineProperty(event, "code", { value: 1008 });
    FakeSocket.all[0]!.readyState = FakeSocket.CLOSED;
    FakeSocket.all[0]!.dispatchEvent(event);
    await Bun.sleep(5);
    expect(calls).toEqual([[1008, 1]]);
    expect(FakeSocket.all).toHaveLength(1);
    expect(sockets.load("/chat/1")).not.toBe(controller);
    sockets.closeAll();
  });

  it("cancels pending retries on abort and unload", async () => {
    const sockets = hub();
    const abort = new AbortController();
    const first = sockets.load("/chat/1", { signal: abort.signal, retry: { attempts: 1, delay: 15 } });
    FakeSocket.all[0]!.close();
    abort.abort();
    await Bun.sleep(30);
    expect(FakeSocket.all).toHaveLength(1);
    const second = sockets.load("/chat/1", { retry: { attempts: 1, delay: 15 } });
    expect(second).not.toBe(first);
    FakeSocket.all[1]!.close();
    sockets.unload("/chat/1");
    await Bun.sleep(30);
    expect(FakeSocket.all).toHaveLength(2);
    expect(sockets.load("/chat/1")).not.toBe(second);
    sockets.closeAll();
  });

  it("releases ownership when a retry constructor fails", async () => {
    const sockets = hub();
    const first = sockets.load("/chat/1", { retry: { attempts: 1, delay: 0 } });
    FakeSocket.all[0]!.close();
    class ThrowingSocket { constructor() { throw new Error("reconnect"); } }
    Object.assign(globalThis, { WebSocket: ThrowingSocket });
    await Bun.sleep(5);
    expect(first.state.value).toBe("closed");
    Object.assign(globalThis, { WebSocket: FakeSocket });
    expect(sockets.load("/chat/1")).not.toBe(first);
    sockets.closeAll();
  });

  it("increments retry numbers and caps and resets backoff after open", async () => {
    const originalTimeout = globalThis.setTimeout;
    const delays: number[] = [];
    const observedTimeout = ((callback: TimerHandler, delay?: number, ...args: unknown[]) => {
      delays.push(delay ?? 0);
      return originalTimeout(callback, 0, ...args);
    }) as typeof setTimeout;
    Object.assign(globalThis, { setTimeout: observedTimeout });
    const sockets = hub();
    try {
      const numbers: number[] = [];
      sockets.load("/chat/1", { retry: { attempts: 3, delay: 10, maxDelay: 15,
        shouldRetry: (_event, number) => { numbers.push(number); return true; },
      } });
      for (let index = 0; index < 3; index++) {
        FakeSocket.all[index]!.close();
        await Bun.sleep(5);
      }
      FakeSocket.all[3]!.open();
      FakeSocket.all[3]!.close();
      await Bun.sleep(5);
      expect(numbers).toEqual([1, 2, 3, 1]);
      expect(delays).toEqual([10, 15, 15, 10]);
    } finally {
      sockets.closeAll();
      Object.assign(globalThis, { setTimeout: originalTimeout });
    }
  });

  it("keeps a replacement created by a synchronous close callback", () => {
    const routes = new RouteBook();
    let sockets: SocketHub;
    let replacement: SocketController | undefined;
    class ReplacingSocket extends SocketController {
      override close() { sockets.unload("/chat/1"); replacement = sockets.load("/chat/1"); }
    }
    routes.add("/chat/:id", ReplacingSocket, "socket");
    sockets = new SocketHub({ routes });
    const first = sockets.load("/chat/1");
    FakeSocket.all[0]!.close();
    expect(replacement).not.toBe(first);
    expect(sockets.load("/chat/1")).toBe(replacement);
    sockets.closeAll();
  });

  it("releases ownership when construction or a close callback fails", () => {
    const routes = new RouteBook();
    class ThrowingClose extends SocketController { override close() { throw new Error("close"); } }
    routes.add("/chat/:id", ThrowingClose, "socket");
    const sockets = new SocketHub({ routes });
    class ThrowingSocket { constructor() { throw new Error("construction"); } }
    Object.assign(globalThis, { WebSocket: ThrowingSocket });
    expect(() => sockets.load("/chat/1")).toThrow("construction");
    Object.assign(globalThis, { WebSocket: FakeSocket });
    const first = sockets.load("/chat/1");
    FakeSocket.all[0]!.close();
    expect(sockets.load("/chat/1")).not.toBe(first);
    sockets.closeAll();
  });

  it("ends ownership after a thrown retry predicate and after abort", () => {
    const sockets = hub();
    const first = sockets.load("/chat/1", { retry: { attempts: 1, shouldRetry: () => { throw new Error("predicate"); } } });
    FakeSocket.all[0]!.close();
    const abort = new AbortController();
    const second = sockets.load("/chat/1", { signal: abort.signal });
    expect(second).not.toBe(first);
    abort.abort();
    expect(sockets.load("/chat/1")).not.toBe(second);
    sockets.closeAll();
  });
});
