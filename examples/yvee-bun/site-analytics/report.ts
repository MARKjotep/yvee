import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";

export type AnalyticsReport = {
  windowDays: number;
  pageViewsByDay: { day: string; count: number }[];
  topRoutes: { route: string; count: number }[];
  p95CommitMsBySource: { source: string; p95Ms: number | null; overflow: boolean }[];
  htmlGetsByDay: { day: string; count: number }[];
};

export function readAnalyticsReport(dbPath: string, windowDays = 30, now = new Date()): AnalyticsReport {
  if (!Number.isInteger(windowDays) || windowDays < 1 || windowDays > 30) throw new RangeError("windowDays must be an integer from 1 to 30");
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (windowDays - 1))).toISOString().slice(0, 10);
  if (!existsSync(dbPath)) return { windowDays, pageViewsByDay: [], topRoutes: [], p95CommitMsBySource: [], htmlGetsByDay: [] };
  const db = new Database(dbPath, { readonly: true });
  try {
    const tables = new Set((db.query("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]).map((row) => row.name));
    const pageViewsByDay = tables.has("page_views")
      ? db.query("SELECT day, SUM(count) AS count FROM page_views WHERE day >= ? GROUP BY day ORDER BY day").all(start) as { day: string; count: number }[] : [];
    const topRoutes = tables.has("page_views")
      ? db.query("SELECT route, SUM(count) AS count FROM page_views WHERE day >= ? GROUP BY route ORDER BY count DESC, route ASC LIMIT 10").all(start) as { route: string; count: number }[] : [];
    const bins = tables.has("timings")
      ? db.query("SELECT source, bucket, SUM(count) AS count FROM timings WHERE day >= ? GROUP BY source, bucket ORDER BY source, bucket").all(start) as { source: string; bucket: number; count: number }[] : [];
    const p95CommitMsBySource: AnalyticsReport["p95CommitMsBySource"] = [];
    for (const source of ["mount", "navigation", "history"]) {
      const sourceBins = bins.filter((bin) => bin.source === source);
      const total = sourceBins.reduce((sum, bin) => sum + bin.count, 0);
      if (total === 0) continue;
      const rank = Math.ceil(total * 0.95);
      let cumulative = 0;
      let bucket = 0;
      for (const bin of sourceBins) { cumulative += bin.count; if (cumulative >= rank) { bucket = bin.bucket; break; } }
      p95CommitMsBySource.push({ source, p95Ms: bucket === 6001 ? null : bucket * 10, overflow: bucket === 6001 });
    }
    const htmlGetsByDay = tables.has("html_gets")
      ? db.query("SELECT day, count FROM html_gets WHERE day >= ? ORDER BY day").all(start) as { day: string; count: number }[] : [];
    return { windowDays, pageViewsByDay, topRoutes, p95CommitMsBySource, htmlGetsByDay };
  } finally { db.close(); }
}

if (import.meta.main) {
  const [, , dbPath, daysArg = "30"] = Bun.argv;
  if (!dbPath) {
    console.error("Usage: bun run examples/yvee-bun/site-analytics/report.ts <database-path> [window-days]");
    process.exitCode = 2;
  } else {
    try { console.log(JSON.stringify(readAnalyticsReport(dbPath, Number(daysArg)), null, 2)); }
    catch { console.error("Unable to read analytics report. Check the database path and reporting window."); process.exitCode = 1; }
  }
}
