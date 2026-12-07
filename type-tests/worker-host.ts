import { serveWorker } from "yvee/worker";
serveWorker({ double: (input: number) => input * 2, label: async (input: string) => input });
