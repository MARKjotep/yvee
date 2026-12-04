import { createFullStackHost } from "./full-stack-host";

const build = await Bun.build({
  entrypoints: [`${import.meta.dir}/full-stack-client.ts`],
  target: "browser",
});
const entry = build.outputs.find(output => output.kind === "entry-point");
if (!build.success || !entry) throw new Error("Could not build the Rossa/Yvee browser fixture.");

const { host } = createFullStackHost(Bun.env.YVEE_BUN_BASE_PATH ?? "/", await entry.text());
await host.start({ hostname: "127.0.0.1", port: Number(Bun.env.YVEE_BUN_PORT) });
