import { Database } from "bun:sqlite";
import { chmod, link, mkdtemp, realpath, rm, stat } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { assertPilotSnapshot } from "../src/database";

/** Make a consistent snapshot including committed WAL data; never replace another file. */
export async function snapshotPilotDatabase(source: string, destination: string): Promise<void> {
  const sourcePath = await realpath(resolve(source));
  if (!(await stat(sourcePath)).isFile()) throw new Error("Source must be a regular SQLite file");
  const destinationPath = resolve(destination);
  const scratch = await mkdtemp(join(dirname(destinationPath), ".pilot-snapshot-"));
  const staged = join(scratch, "snapshot.sqlite");
  try {
    const db = new Database(sourcePath, { readonly: true, strict: true });
    try {
      db.run("PRAGMA busy_timeout = 3000");
      assertPilotSnapshot(db);
      db.query("VACUUM INTO ?").run(staged);
    } finally {
      db.close();
    }
    await chmod(staged, 0o600);
    const check = new Database(staged, { readonly: true, strict: true });
    try { assertPilotSnapshot(check); }
    finally { check.close(); }
    // Same-filesystem hard link publishes a complete snapshot and refuses an existing name.
    await link(staged, destinationPath);
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  const [operation, source, destination, extra] = Bun.argv.slice(2);
  try {
    if ((operation !== "backup" && operation !== "restore") || !source || !destination || extra) {
      throw new Error("Usage: bun run db <backup|restore> <source.sqlite> <new-destination.sqlite>");
    }
    await snapshotPilotDatabase(source, destination);
    console.log(`${operation} verified: ${resolve(destination)}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
