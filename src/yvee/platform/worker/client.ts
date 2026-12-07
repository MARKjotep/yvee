import { requireWorkerWindow } from "./browser-environment";
import type { WorkerClient, WorkerFactory } from "./contracts";
import { hasWorkerEnvelope, workerProtocol } from "./protocol";

type WorkerOperation = (input: never) => unknown;
type Pending = { resolve: (value: unknown) => void; reject: (reason: unknown) => void; cleanup: () => void };

/** Lazily owns a dedicated worker until disposal or a transport failure. */
export function workerClient<Operations extends { [Name in keyof Operations]: WorkerOperation }>(
  factory: WorkerFactory,
): WorkerClient<Operations> {
  let worker: Worker | undefined;
  let terminal: unknown;
  let closed = false;
  let nextId = 1;
  const pending = new Map<number, Pending>();

  function settle(id: number, success: boolean, value: unknown): void {
    const entry = pending.get(id);
    if (!entry) return;
    pending.delete(id);
    entry.cleanup();
    if (success) entry.resolve(value); else entry.reject(value);
  }
  function stop(reason: unknown): void {
    if (closed) return;
    closed = true;
    terminal = reason;
    if (worker) {
      worker.removeEventListener("message", onMessage);
      worker.removeEventListener("error", onError);
      worker.removeEventListener("messageerror", onMessageError);
      worker.terminate();
      worker = undefined;
    }
    for (const id of pending.keys()) settle(id, false, reason);
  }
  function onMessage(event: MessageEvent): void {
    const data: unknown = event.data;
    if (!hasWorkerEnvelope(data) || !pending.has(data.id)) return;
    const reply = data as unknown as Record<string, unknown>;
    if (reply.kind === "success" && Object.hasOwn(reply, "value")) {
      settle(data.id, true, reply.value);
    } else if (reply.kind === "failure" && typeof reply.error === "object" && reply.error !== null &&
      typeof (reply.error as Record<string, unknown>).name === "string" &&
      typeof (reply.error as Record<string, unknown>).message === "string") {
      const record = reply.error as { name: string; message: string };
      const error = new Error(record.message);
      error.name = record.name;
      settle(data.id, false, error);
    } else {
      settle(data.id, false, new Error("Malformed worker reply."));
    }
  }
  function onError(event: ErrorEvent): void {
    stop(event.error ?? new Error(event.message || "Worker error."));
  }
  function onMessageError(): void { stop(new Error("Worker message could not be deserialized.")); }

  return {
    call(name, input, options) {
      return new Promise((resolve, reject) => {
        if (closed) { reject(terminal); return; }
        if (options?.signal?.aborted) { reject(options.signal.reason); return; }
        if (options?.timeoutMs !== undefined && (!Number.isFinite(options.timeoutMs) || options.timeoutMs < 0)) {
          reject(new RangeError("timeoutMs must be a finite nonnegative number.")); return;
        }
        try {
          requireWorkerWindow();
          if (!worker) {
            worker = factory();
            worker.addEventListener("message", onMessage);
            worker.addEventListener("error", onError);
            worker.addEventListener("messageerror", onMessageError);
          }
        } catch (error) {
          // An SSR call does not create or poison a client; factory failures do.
          if (typeof window !== "undefined" && typeof window.Worker === "function") stop(error);
          reject(error); return;
        }
        if (options?.signal?.aborted) { reject(options.signal.reason); return; }
        const id = nextId++;
        let timer: ReturnType<typeof setTimeout> | undefined;
        const onAbort = () => settle(id, false, options!.signal!.reason);
        const cleanup = () => {
          if (timer !== undefined) clearTimeout(timer);
          options?.signal?.removeEventListener("abort", onAbort);
        };
        pending.set(id, { resolve: resolve as (value: unknown) => void, reject, cleanup });
        options?.signal?.addEventListener("abort", onAbort, { once: true });
        if (options?.timeoutMs !== undefined) {
          timer = setTimeout(() => settle(id, false, new Error("Worker call timed out.")), options.timeoutMs);
        }
        try {
          worker!.postMessage({ protocol: workerProtocol, kind: "request", id, name, input }, [...(options?.transfer ?? [])]);
        } catch (error) { settle(id, false, error); }
      });
    },
    dispose() { stop(new Error("Worker client has been disposed.")); },
  };
}
