import { workerClient } from "yvee/worker";

type Operations = { double(input: number): Promise<number>; label(input: { id: string }): string };
const client = workerClient<Operations>(() => new Worker("worker.js"));
const result: Promise<number> = client.call("double", 2);
const label: Promise<string> = client.call("label", { id: "x" });
// @ts-expect-error Unknown operation names are rejected.
client.call("unknown", 2);
// @ts-expect-error Inputs follow the selected operation.
client.call("double", "2");
// @ts-expect-error Results retain the operation return type.
const wrong: Promise<string> = client.call("double", 2);
void [result, label, wrong];
