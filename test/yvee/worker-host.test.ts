import { expect, test } from "bun:test";
import { serveWorker } from "../../src/yvee/platform/worker/host";
import { workerProtocol } from "../../src/yvee/platform/worker/protocol";

test("serveWorker rejects outside a dedicated worker", () => {
  expect(() => serveWorker({})).toThrow("dedicated worker");
});

test("worker dispatch validates requests and returns bounded failures", async () => {
  const original = Object.getOwnPropertyDescriptor(
    globalThis,
    "DedicatedWorkerGlobalScope",
  );
  const originalPrototype = Object.getPrototypeOf(globalThis);
  const originalAdd = Object.getOwnPropertyDescriptor(
    globalThis,
    "addEventListener",
  );
  const originalPost = Object.getOwnPropertyDescriptor(
    globalThis,
    "postMessage",
  );
  class FakeScope {}
  let listener: ((event: MessageEvent) => void) | undefined;
  const replies: any[] = [];
  Object.setPrototypeOf(globalThis, FakeScope.prototype);
  Object.defineProperty(globalThis, "DedicatedWorkerGlobalScope", {
    configurable: true,
    value: FakeScope,
  });
  Object.defineProperty(globalThis, "addEventListener", {
    configurable: true,
    value: (_: string, callback: typeof listener) => {
      listener = callback;
    },
  });
  Object.defineProperty(globalThis, "postMessage", {
    configurable: true,
    value: (reply: any) => {
      if (reply.kind === "success" && typeof reply.value === "function")
        throw new Error("Cannot clone");
      replies.push(reply);
    },
  });
  try {
    serveWorker({
      sync: (n: number) => n + 1,
      async: async (n: number) => n * 2,
      bad: () => {
        throw new Error("x".repeat(2000));
      },
      clone: () => () => {},
    });
    const send = (value: unknown) => listener!({ data: value } as MessageEvent);
    const request = (id: number, name: string, input: unknown = undefined) => ({
      protocol: workerProtocol,
      id,
      kind: "request",
      name,
      input,
    });
    send({ unrelated: true });
    send({ protocol: workerProtocol, id: 0, kind: "request" });
    send(request(1, "sync", 2));
    send(request(2, "async", 3));
    send(request(3, "toString"));
    send({ protocol: workerProtocol, id: 4, kind: "request", name: "sync" });
    send(request(5, "bad"));
    send(request(6, "clone"));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(replies).toHaveLength(6);
    expect(replies.find((r) => r.id === 1).value).toBe(3);
    expect(replies.find((r) => r.id === 2).value).toBe(6);
    for (const id of [3, 4, 5, 6])
      expect(replies.find((r) => r.id === id).kind).toBe("failure");
    expect(replies.find((r) => r.id === 5).error.message).toHaveLength(1000);
  } finally {
    Object.setPrototypeOf(globalThis, originalPrototype);
    if (original)
      Object.defineProperty(globalThis, "DedicatedWorkerGlobalScope", original);
    else Reflect.deleteProperty(globalThis, "DedicatedWorkerGlobalScope");
    if (originalAdd)
      Object.defineProperty(globalThis, "addEventListener", originalAdd);
    else Reflect.deleteProperty(globalThis, "addEventListener");
    if (originalPost)
      Object.defineProperty(globalThis, "postMessage", originalPost);
    else Reflect.deleteProperty(globalThis, "postMessage");
  }
});
