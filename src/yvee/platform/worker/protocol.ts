export const workerProtocol = "yvee:worker:v1";

interface WorkerEnvelope {
  protocol: typeof workerProtocol;
  id: number;
}

export interface WorkerRequest extends WorkerEnvelope {
  kind: "request";
  name: string;
  input: unknown;
}

export type WorkerReply = WorkerEnvelope & (
  | { kind: "success"; value: unknown }
  | { kind: "failure"; error: { name: string; message: string } }
);

/** Locate a message on this protocol before validating its operation or reply payload. */
export function hasWorkerEnvelope(value: unknown): value is WorkerEnvelope {
  if (typeof value !== "object" || value === null) return false;
  if (!("protocol" in value) || !Object.hasOwn(value, "protocol")) return false;
  if (!("id" in value) || !Object.hasOwn(value, "id")) return false;
  return value.protocol === workerProtocol &&
    typeof value.id === "number" && Number.isSafeInteger(value.id) && value.id > 0;
}
