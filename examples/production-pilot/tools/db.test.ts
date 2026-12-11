import { Database } from "bun:sqlite";
import { expect, test } from "bun:test";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { assertPilotSnapshot, openPilotDatabase, tasksSchema } from "../src/database";
import { snapshotPilotDatabase } from "./db";

const version = (db: Database) =>
  db.query<{ user_version: number }, []>("PRAGMA user_version").get()!.user_version;

test("adopts the exact former pilot schema without discarding rows", async () => {
  const dir = await mkdtemp(join(tmpdir(), "yvee-pilot-migration-"));
  try {
    const path = join(dir, "old.sqlite");
    const old = new Database(path, { create: true });
    old.run(tasksSchema.replace("CREATE TABLE", "CREATE TABLE IF NOT EXISTS"));
    old.run("INSERT INTO tasks(title, done) VALUES (?, 1)", ["Earlier task"]);
    expect(version(old)).toBe(0);
    old.close();
    const migrated = openPilotDatabase(path);
    try {
      assertPilotSnapshot(migrated);
      expect(version(migrated)).toBe(1);
      expect(migrated.query("SELECT title, done FROM tasks").get()).toEqual({ title: "Earlier task", done: 1 });
    } finally { migrated.close(); }
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("backs up committed WAL data during an open session and restores to a new path", async () => {
  const dir = await mkdtemp(join(tmpdir(), "yvee-pilot-snapshot-"));
  try {
    const livePath = join(dir, "live.sqlite"), backup = join(dir, "backup.sqlite"), restored = join(dir, "restored.sqlite");
    const live = openPilotDatabase(livePath);
    try {
      live.run("PRAGMA wal_autocheckpoint = 0");
      live.run("INSERT INTO tasks(title, done) VALUES (?, 1)", ["Committed in WAL"]);
      expect((await stat(livePath + "-wal")).size).toBeGreaterThan(0);
      await snapshotPilotDatabase(livePath, backup);
      expect((await stat(backup)).mode & 0o777).toBe(0o600);
      live.run("INSERT INTO tasks(title) VALUES (?)", ["After backup"]);
      await snapshotPilotDatabase(backup, restored);
      const copy = openPilotDatabase(restored);
      try {
        expect(copy.query("SELECT title, done FROM tasks").all()).toEqual([{ title: "Committed in WAL", done: 1 }]);
      } finally { copy.close(); }
      await expect(snapshotPilotDatabase(backup, livePath)).rejects.toMatchObject({ code: "EEXIST" });
      expect(live.query("SELECT title FROM tasks ORDER BY id").all()).toEqual([
        { title: "Committed in WAL" }, { title: "After backup" },
      ]);
    } finally { live.close(); }
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("refuses foreign schema, unversioned snapshots and future schema versions", async () => {
  const dir = await mkdtemp(join(tmpdir(), "yvee-pilot-version-"));
  try {
    const wrongPath = join(dir, "foreign.sqlite"), output = join(dir, "not-created.sqlite");
    const foreign = new Database(wrongPath, { create: true });
    foreign.run("CREATE TABLE unrelated(value TEXT)");
    foreign.run("INSERT INTO unrelated VALUES ('keep me')");
    foreign.close();
    expect(() => openPilotDatabase(wrongPath)).toThrow("unrecognized");
    await expect(snapshotPilotDatabase(wrongPath, output)).rejects.toThrow("not a supported versioned");
    expect(await Bun.file(output).exists()).toBe(false);
    const check = new Database(wrongPath, { readonly: true });
    try {
      expect(version(check)).toBe(0);
      expect(check.query("SELECT value FROM unrelated").get()).toEqual({ value: "keep me" });
    } finally { check.close(); }

    const futurePath = join(dir, "future.sqlite");
    const future = openPilotDatabase(futurePath);
    future.run("PRAGMA user_version = 2");
    future.close();
    expect(() => openPilotDatabase(futurePath)).toThrow("Unsupported Yvee pilot database version");
  } finally { await rm(dir, { recursive: true, force: true }); }
});
