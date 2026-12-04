import { readAnalyticsReport } from "../yvee-bun/site-analytics/report";

if (import.meta.main) {
  const [, , dbPath, daysArg = "30"] = Bun.argv;
  if (!dbPath) {
    console.error("Usage: bun run examples/site-analytics/report.ts <database-path> [window-days]");
    process.exitCode = 2;
  } else {
    try { console.log(JSON.stringify(readAnalyticsReport(dbPath, Number(daysArg)), null, 2)); }
    catch { console.error("Unable to read analytics report. Check the database path and reporting window."); process.exitCode = 1; }
  }
}
