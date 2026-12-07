/// <reference path="./assets.d.ts" />
type WorkerOperation$1 = (input: never) => unknown;
interface WorkerCallOptions {
    signal?: AbortSignal;
    timeoutMs?: number;
    transfer?: readonly Transferable[];
}
interface WorkerClient<Operations extends {
    [Name in keyof Operations]: WorkerOperation$1;
}> {
    call<Name extends Extract<keyof Operations, string>>(name: Name, input: Parameters<Operations[Name]>[0], options?: WorkerCallOptions): Promise<Awaited<ReturnType<Operations[Name]>>>;
    dispose(): void;
}
type WorkerFactory = () => Worker;

type WorkerOperation = (input: never) => unknown;
/** Lazily owns a dedicated worker until disposal or a transport failure. */
declare function workerClient<Operations extends {
    [Name in keyof Operations]: WorkerOperation;
}>(factory: WorkerFactory): WorkerClient<Operations>;

type Operation = (input: never) => unknown;
/** Register operations only when explicitly called in a dedicated worker entry. */
declare function serveWorker<Operations extends {
    [Name in keyof Operations]: Operation;
}>(operations: Operations): void;

export { serveWorker, workerClient };
export type { WorkerCallOptions, WorkerClient, WorkerFactory };
