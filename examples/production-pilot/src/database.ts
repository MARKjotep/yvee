import { Database } from "bun:sqlite";

export const schemaVersion = 1;
const applicationId = 0x59564545; // YVEE
export const tasksSchema = "CREATE TABLE tasks (id INTEGER PRIMARY KEY, title TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0 CHECK(done IN (0,1)))";

function metadata(db: Database) {
  return {
    app: db.query<{ application_id: number }, []>("PRAGMA application_id").get()!.application_id,
    version: db.query<{ user_version: number }, []>("PRAGMA user_version").get()!.user_version,
    objects: db.query<{ type: string; name: string; sql: string | null }, []>(
      "SELECT type, name, sql FROM sqlite_schema WHERE substr(name, 1, 7) <> 'sqlite_' ORDER BY name",
    ).all(),
  };
}

function assertTaskSchema(objects: ReturnType<typeof metadata>["objects"]) {
  const one = objects[0];
  const normalized = (sql: string) => sql.toLowerCase().replace(/\s/g, "");
  if (objects.length !== 1 || one?.name !== "tasks" || one.type !== "table" ||
      one.sql === null || normalized(one.sql) !== normalized(tasksSchema)) {
    throw new Error("Refusing to use an unrecognized tasks database schema");
  }
}

export function assertPilotSnapshot(db: Database): void {
  const { app, version, objects } = metadata(db);
  if (app !== applicationId || version !== schemaVersion) {
    throw new Error("Snapshot is not a supported versioned Yvee pilot database");
  }
  assertTaskSchema(objects);
  const check = db.query<{ quick_check: string }, []>("PRAGMA quick_check(1)").get();
  if (check?.quick_check !== "ok") throw new Error("SQLite snapshot integrity check failed");
}

export function openPilotDatabase(path: string): Database {
  const db = new Database(path, { create: true });
  try {
    db.run("PRAGMA busy_timeout = 3000");
    db.transaction(() => {
      const { app, version, objects } = metadata(db);
      if (app === applicationId && version === schemaVersion) {
        assertTaskSchema(objects);
        return;
      }
      if (app !== 0 || version !== 0) throw new Error("Unsupported Yvee pilot database version");
      // Only adopt the exact former loopback prototype or a new empty file.
      if (objects.length === 0) db.run(tasksSchema);
      else assertTaskSchema(objects);
      db.run(`PRAGMA application_id = ${applicationId}`);
      db.run(`PRAGMA user_version = ${schemaVersion}`);
    }).immediate();
    db.run("PRAGMA journal_mode = WAL");
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}
