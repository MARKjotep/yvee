import { mkdtemp } from "node:fs/promises";
import { join } from "node:path";
import { buildBrowserClient } from "../shared/build-browser-client";

function normalizeBasePath(value: string | undefined): string {
  if (!value || value === "/") return "/";
  const segments = value.split("/").filter(Boolean);
  if (segments.some(segment => segment === "." || segment === "..")) {
    throw new Error(`Invalid YVEE_ANALYTICS_BASE_PATH: ${value}`);
  }
  return `/${segments.join("/")}`;
}

export async function buildClient(options: {
  out?: string;
  enabled?: boolean;
  basePath?: string;
} = {}): Promise<string> {
  const basePath = normalizeBasePath(options.basePath ?? Bun.env.YVEE_ANALYTICS_BASE_PATH);
  const out = options.out ?? await mkdtemp(join(Bun.env.TMPDIR ?? "/tmp", "yvee-site-analytics-client-"));
  const result = await buildBrowserClient({
    appDirectory: import.meta.dir,
    out,
    entryName: "index.js",
    development: true,
    define: {
      "process.env.YVEE_ANALYTICS_ENABLED": String(options.enabled ?? Bun.env.YVEE_ANALYTICS_ENABLED === "1"),
      "process.env.YVEE_ANALYTICS_BASE_PATH": basePath,
    },
  });
  if (!result.success) {
    const diagnostics = result.logs.map(log => log.message).join("\n");
    throw new Error(`Site analytics client build failed${diagnostics ? `:\n${diagnostics}` : "."}`);
  }
  return out;
}

// Callable in isolation for build checks and tooling; importing this module never starts Rossa.
