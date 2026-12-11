import { defineConfig } from '@playwright/test';
import type { BunDemoOptions } from './browser/fixture/bun-demo-test';

const fixturePort = Number(process.env.YVEE_FIXTURE_PORT ?? 3851);
const bunDemoPort = Number(process.env.YVEE_BUN_PORT ?? 3852);
const bunDemoOrigin = `http://127.0.0.1:${bunDemoPort}`;
const bunDemoBasePath = (process.env.YVEE_BUN_BASE_PATH ?? '/').split('/').filter(Boolean).join('/');
const bunDemoReadyPath = bunDemoBasePath ? `/${bunDemoBasePath}/` : '/';

export default defineConfig<BunDemoOptions>({
  testDir: './browser',
  testIgnore: ['**/production-smoke.spec.ts', '**/production-startup-metrics.perf.ts'],
  fullyParallel: true,
  timeout: 30_000,
  use: { baseURL: `http://127.0.0.1:${fixturePort}`, bunDemoOrigin, trace: 'retain-on-failure' },
  projects: ['chromium', 'firefox', 'webkit'].map(name => ({ name, use: { browserName: name as 'chromium' | 'firefox' | 'webkit' } })),
  webServer: [{
    command: `YVEE_FIXTURE_PORT=${fixturePort} bun run browser/fixture/server.ts`,
    url: `http://127.0.0.1:${fixturePort}/health`,
    reuseExistingServer: false,
  }, {
    command: `YVEE_BUN_PORT=${bunDemoPort} bun run examples/yvee-bun/server.ts`,
    url: `${bunDemoOrigin}${bunDemoReadyPath}`,
    reuseExistingServer: false,
  }],
});
