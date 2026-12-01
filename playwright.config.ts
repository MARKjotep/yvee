import { defineConfig } from '@playwright/test';

const fixturePort = Number(process.env.YVEE_FIXTURE_PORT ?? 3851);

export default defineConfig({
  testDir: './browser',
  fullyParallel: true,
  timeout: 30_000,
  use: { baseURL: `http://127.0.0.1:${fixturePort}`, trace: 'retain-on-failure' },
  projects: ['chromium', 'firefox', 'webkit'].map(name => ({ name, use: { browserName: name as 'chromium' | 'firefox' | 'webkit' } })),
  webServer: [{
    command: `YVEE_FIXTURE_PORT=${fixturePort} bun run browser/fixture/server.ts`,
    url: `http://127.0.0.1:${fixturePort}/health`,
    reuseExistingServer: false,
  }, {
    command: "YVEE_BUN_PORT=3852 bun run test/yvee-bun/server.ts",
    url: "http://127.0.0.1:3852/",
    reuseExistingServer: false,
  }],
});
