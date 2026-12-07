type WorkerOperation = (input: never) => unknown;

export interface WorkerCallOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  transfer?: readonly Transferable[];
}

export interface WorkerClient<
  Operations extends { [Name in keyof Operations]: WorkerOperation },
> {
  call<Name extends Extract<keyof Operations, string>>(
    name: Name,
    input: Parameters<Operations[Name]>[0],
    options?: WorkerCallOptions,
  ): Promise<Awaited<ReturnType<Operations[Name]>>>;
  dispose(): void;
}

export type WorkerFactory = () => Worker;
