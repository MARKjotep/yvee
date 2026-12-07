import { hasWorkerEnvelope, workerProtocol } from "./protocol";

type Operation = (input: never) => unknown;
type DedicatedScope = {
  addEventListener(type: "message", listener: (event: MessageEvent) => void): void;
  postMessage(message: unknown): void;
};

/** Register operations only when explicitly called in a dedicated worker entry. */
export function serveWorker<Operations extends { [Name in keyof Operations]: Operation }>(operations: Operations): void {
  const globals = globalThis as unknown as {
    DedicatedWorkerGlobalScope?: { new (...args: never[]): DedicatedScope };
  };
  if (typeof globals.DedicatedWorkerGlobalScope !== "function" ||
      !(globalThis instanceof globals.DedicatedWorkerGlobalScope)) {
    throw new Error("serveWorker requires a dedicated worker");
  }
  const scope = globalThis as unknown as DedicatedScope;
  scope.addEventListener("message", event => {
    const request: unknown = event.data;
    if (!hasWorkerEnvelope(request)) return;
    const fail = (error: unknown): void => {
      let name = "Error";
      let message = "Worker operation failed";
      if (error instanceof Error) {
        name = typeof error.name === "string" ? error.name.slice(0, 100) : name;
        message = typeof error.message === "string" ? error.message.slice(0, 1000) : message;
      }
      scope.postMessage({ protocol: workerProtocol, id: request.id, kind: "failure", error: { name, message } });
    };
    if (!("kind" in request) || !Object.hasOwn(request, "kind") || request.kind !== "request" ||
        !("name" in request) || !Object.hasOwn(request, "name") || typeof request.name !== "string" ||
        !("input" in request) || !Object.hasOwn(request, "input") ||
        !Object.hasOwn(operations, request.name) || typeof operations[request.name as keyof Operations] !== "function") {
      fail(new Error("Invalid worker request"));
      return;
    }
    const handler = operations[request.name as keyof Operations] as Operation;
    void (async () => {
      try {
        const value = await handler(request.input as never);
        scope.postMessage({ protocol: workerProtocol, id: request.id, kind: "success", value });
      } catch (error) {
        fail(error);
      }
    })();
  });
}
