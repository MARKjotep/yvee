import { Database } from "bun:sqlite";
import { chmodSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

export type PageViewEvent = {
  name: "page_view";
  eventId: string;
  routePattern: string;
  previousRoutePattern?: string;
  source: "mount" | "navigation" | "history";
  commitMs: number;
};

export type CollectorOptions = {
  enabled: boolean;
  origin: string;
  routes: readonly string[];
  dbPath: string;
  clock?: () => Date;
};

const MAX_BODY_BYTES = 1024;
const RETENTION_DAYS = 30;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function normalizeOrigin(value: string): string | null {
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.pathname !== "/" || url.search || url.hash) return null;
    return url.origin;
  } catch { return null; }
}

function validPattern(pattern: string): boolean {
  return pattern.startsWith("/") && pattern.length <= 200 && !/[?#\\\s]/.test(pattern) &&
    pattern.split("/").every((part) => part === "" || /^[A-Za-z0-9._:-]+$/.test(part));
}

function validEvent(value: unknown, routes: ReadonlySet<string>): value is PageViewEvent {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const e = value as Record<string, unknown>;
  const keys = Object.keys(e).sort().join(",");
  if (keys !== "commitMs,eventId,name,routePattern,source" && keys !== "commitMs,eventId,name,previousRoutePattern,routePattern,source") return false;
  return e.name === "page_view" && typeof e.eventId === "string" && UUID.test(e.eventId) &&
    typeof e.routePattern === "string" && routes.has(e.routePattern) &&
    (e.previousRoutePattern === undefined || (typeof e.previousRoutePattern === "string" && routes.has(e.previousRoutePattern))) &&
    (e.source === "mount" || e.source === "navigation" || e.source === "history") &&
    typeof e.commitMs === "number" && Number.isFinite(e.commitMs) && e.commitMs >= 0;
}

function utcDay(date: Date): string { return date.toISOString().slice(0, 10); }

export function createPageViewCollector(options: CollectorOptions): (request: Request) => Promise<Response> {
  const origin = normalizeOrigin(options.origin);
  const routes = new Set(options.routes.filter(validPattern));
  if (!options.dbPath) throw new TypeError("dbPath is required");
  if (!options.enabled) return async () => new Response(null, { status: 404 });
  mkdirSync(dirname(options.dbPath), { recursive: true, mode: 0o700 });
  const db = new Database(options.dbPath, { create: true });
  try { chmodSync(options.dbPath, 0o600); } catch { /* Existing databases may have platform-specific permissions. */ }
  db.exec(`PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS receipts (event_id TEXT PRIMARY KEY, day TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS receipts_day ON receipts(day);
    CREATE TABLE IF NOT EXISTS page_views (day TEXT NOT NULL, route TEXT NOT NULL, count INTEGER NOT NULL, PRIMARY KEY(day, route));
    CREATE TABLE IF NOT EXISTS timings (day TEXT NOT NULL, source TEXT NOT NULL, bucket INTEGER NOT NULL, count INTEGER NOT NULL, PRIMARY KEY(day, source, bucket));
    CREATE TABLE IF NOT EXISTS html_gets (day TEXT PRIMARY KEY, count INTEGER NOT NULL);`);
  const now = options.clock ?? (() => new Date());

  const prune = db.prepare("DELETE FROM receipts WHERE day < ?");
  const pruneViews = db.prepare("DELETE FROM page_views WHERE day < ?");
  const pruneTimings = db.prepare("DELETE FROM timings WHERE day < ?");
  const pruneHtml = db.prepare("DELETE FROM html_gets WHERE day < ?");
  const record = db.transaction((event: PageViewEvent, day: string) => {
    const inserted = db.prepare("INSERT OR IGNORE INTO receipts(event_id, day) VALUES (?, ?)").run(event.eventId, day);
    if (inserted.changes === 0) return false;
    db.prepare("INSERT INTO page_views(day, route, count) VALUES (?, ?, 1) ON CONFLICT(day, route) DO UPDATE SET count = count + 1").run(day, event.routePattern);
    const bucket = event.commitMs > 60_000 ? 6001 : Math.ceil(event.commitMs / 10);
    db.prepare("INSERT INTO timings(day, source, bucket, count) VALUES (?, ?, ?, 1) ON CONFLICT(day, source, bucket) DO UPDATE SET count = count + 1").run(day, event.source, bucket);
    return true;
  });
  const cleanup = db.transaction((cutoff: string) => { prune.run(cutoff); pruneViews.run(cutoff); pruneTimings.run(cutoff); pruneHtml.run(cutoff); });

  return async (request: Request): Promise<Response> => {
    if (!options.enabled || !origin || routes.size === 0) return new Response(null, { status: 404 });
    if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });
    let requestOrigin: string;
    try { requestOrigin = new URL(request.url).origin; } catch { return new Response(null, { status: 403 }); }
    if (requestOrigin !== origin || request.headers.get("origin") !== origin) return new Response(null, { status: 403 });
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type") ?? "")) return new Response(null, { status: 415 });
    const length = request.headers.get("content-length");
    if (length !== null && (!/^\d+$/.test(length) || Number(length) > MAX_BODY_BYTES)) return new Response(null, { status: 413 });
    try {
      const reader = request.body?.getReader();
      if (!reader) return new Response(null, { status: 400 });
      const chunks: Uint8Array[] = [];
      let size = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_BODY_BYTES) { await reader.cancel(); return new Response(null, { status: 413 }); }
        chunks.push(value);
      }
      const body = new Uint8Array(size);
      let offset = 0;
      for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
      const event: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body));
      if (!validEvent(event, routes)) return new Response(null, { status: 400 });
      const receivedAt = now();
      const day = utcDay(receivedAt);
      const cutoffDate = new Date(Date.UTC(receivedAt.getUTCFullYear(), receivedAt.getUTCMonth(), receivedAt.getUTCDate() - (RETENTION_DAYS - 1)));
      try {
        cleanup(utcDay(cutoffDate));
        record(event, day);
      } catch {
        return new Response(null, { status: 500 });
      }
      return new Response(null, { status: 204 });
    } catch {
      return new Response(null, { status: 400 });
    }
  };
}

/** Count host-served HTML GETs independently from browser page views. */
export function recordHtmlGet(dbPath: string, at = new Date()): void {
  mkdirSync(dirname(dbPath), { recursive: true, mode: 0o700 });
  const db = new Database(dbPath, { create: true });
  try {
    try { chmodSync(dbPath, 0o600); } catch { /* best effort */ }
    db.exec("CREATE TABLE IF NOT EXISTS html_gets (day TEXT PRIMARY KEY, count INTEGER NOT NULL)");
    const day = utcDay(at);
    const cutoffDate = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate() - (RETENTION_DAYS - 1)));
    const cutoff = utcDay(cutoffDate);
    db.transaction(() => {
      db.prepare("INSERT INTO html_gets(day, count) VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET count = count + 1").run(day);
      db.prepare("DELETE FROM html_gets WHERE day < ?").run(cutoff);
    })();
  } finally { db.close(); }
}
