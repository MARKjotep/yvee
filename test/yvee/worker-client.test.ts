import { afterEach, expect, test } from "bun:test";
import { workerClient } from "../../src/yvee/platform/worker/client";
import { workerProtocol } from "../../src/yvee/platform/worker/protocol";

type Operations = { double(input: number): number };
class MockWorker extends EventTarget {
  sent: Array<{ id: number; input: unknown }> = [];
  transfers: unknown[] = [];
  terminated = 0;
  failure: unknown;
  postMessage(
    message: { id: number; input: unknown },
    transfer: unknown,
  ): void {
    if (this.failure) throw this.failure;
    this.sent.push(message);
    this.transfers.push(transfer);
  }
  terminate(): void {
    this.terminated++;
  }
  reply(id: number, data: object): void {
    this.dispatchEvent(
      new MessageEvent("message", {
        data: { protocol: workerProtocol, id, ...data },
      }),
    );
  }
}
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
function browser(): void {
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { Worker: function () {} },
  });
}
afterEach(() => {
  if (originalWindow)
    Object.defineProperty(globalThis, "window", originalWindow);
  else Reflect.deleteProperty(globalThis, "window");
});
function setup() {
  browser();
  const worker = new MockWorker();
  let factories = 0;
  const client = workerClient<Operations>(() => {
    factories++;
    return worker as unknown as Worker;
  });
  return { worker, client, factories: () => factories };
}

test("SSR and pre-aborted calls do not start a worker", async () => {
  let factories = 0;
  const client = workerClient<Operations>(() => {
    factories++;
    return new MockWorker() as unknown as Worker;
  });
  await expect(client.call("double", 1)).rejects.toThrow("browser window");
  browser();
  const controller = new AbortController();
  controller.abort("cancelled");
  await expect(
    client.call("double", 1, { signal: controller.signal }),
  ).rejects.toBe("cancelled");
  expect(factories).toBe(0);
  client.dispose();
});

test("correlates out-of-order replies, ignores duplicates and forwards transfers", async () => {
  const { client, worker, factories } = setup();
  const buffer = new ArrayBuffer(4);
  const first = client.call("double", 1, { transfer: [buffer] });
  const second = client.call("double", 2);
  expect(factories()).toBe(1);
  expect(worker.transfers[0]).toEqual([buffer]);
  worker.reply(2, { kind: "success", value: 4 });
  worker.reply(2, { kind: "success", value: 99 });
  worker.reply(1, { kind: "success", value: 2 });
  expect(await first).toBe(2);
  expect(await second).toBe(4);
  client.dispose();
  client.dispose();
  expect(worker.terminated).toBe(1);
});

test("isolates posting failures and rejects malformed matching replies", async () => {
  const { client, worker } = setup();
  const cloneError = new Error("clone failure");
  worker.failure = cloneError;
  await expect(client.call("double", 1)).rejects.toBe(cloneError);
  worker.failure = undefined;
  const pending = client.call("double", 2);
  worker.reply(2, { kind: "success" });
  await expect(pending).rejects.toThrow("Malformed");
  const next = client.call("double", 3);
  worker.reply(3, {
    kind: "failure",
    error: { name: "TypeError", message: "bad" },
  });
  await expect(next).rejects.toThrow("bad");
  client.dispose();
});

test("abort and timeout release requests and ignore late replies", async () => {
  const { client, worker } = setup();
  const controller = new AbortController();
  const aborted = client.call("double", 1, { signal: controller.signal });
  controller.abort("stop");
  await expect(aborted).rejects.toBe("stop");
  worker.reply(1, { kind: "success", value: 2 });
  await expect(client.call("double", 2, { timeoutMs: 0 })).rejects.toThrow(
    "timed out",
  );
  await expect(
    client.call("double", 2, { timeoutMs: Infinity }),
  ).rejects.toThrow("finite nonnegative");
  client.dispose();
});

test("worker errors and disposal are terminal and terminate once", async () => {
  const { client, worker } = setup();
  const first = client.call("double", 1);
  const second = client.call("double", 2);
  worker.dispatchEvent(new Event("messageerror"));
  await expect(first).rejects.toThrow("deserialized");
  await expect(second).rejects.toThrow("deserialized");
  await expect(client.call("double", 3)).rejects.toThrow("deserialized");
  client.dispose();
  expect(worker.terminated).toBe(1);
  const other = setup();
  const waiting = other.client.call("double", 1);
  other.client.dispose();
  await expect(waiting).rejects.toThrow("disposed");
  await expect(other.client.call("double", 1)).rejects.toThrow("disposed");
  expect(other.worker.terminated).toBe(1);
});
