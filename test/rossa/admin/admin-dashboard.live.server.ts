import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createAdminHost } from "./admin-host";
import { openAdminStore, type AdminStore } from "./admin-store";

const build = await Bun.build({
  entrypoints: [`${import.meta.dir}/admin-client.ts`],
  target: "browser",
});
const entry = build.outputs.find(output => output.kind === "entry-point");
if (!build.success || !entry) throw new Error("Could not build the admin test fixture.");

const base = Bun.env.YVEE_BUN_BASE_PATH ?? "/";
const directory = await mkdtemp(join(tmpdir(), "rossa-admin-dashboard-"));
let store: AdminStore | undefined;
let server: Awaited<ReturnType<ReturnType<typeof createAdminHost>["start"]>> | undefined;

async function close() {
  try {
    await server?.stop(true);
  } finally {
    try {
      await store?.close();
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }
}

try {
  store = await openAdminStore(join(directory, "admin-fixture.sqlite"));
  const host = createAdminHost(base, store, await entry.text());
  server = await host.start({ hostname: "127.0.0.1", port: Number(Bun.env.YVEE_BUN_PORT ?? 0) });
  const login = new URL(base === "/" ? "/login" : `${base}/login`, server.url);
  console.log(`Admin fixture: ${login.href}`);
} catch (error) {
  await close();
  throw error;
}

let closing: Promise<void> | undefined;
const stop = () => {
  closing ??= close();
  void closing.catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
};
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
