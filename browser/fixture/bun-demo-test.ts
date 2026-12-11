import { test as base } from "@playwright/test";

export type BunDemoOptions = { bunDemoOrigin: string };

// Only demo specs use this origin; the standard suite also has a fixture server.
export const test = base.extend<BunDemoOptions>({
  bunDemoOrigin: ["", { option: true }],
  baseURL: async ({ bunDemoOrigin }, use) => {
    if (!bunDemoOrigin) throw new Error("Set use.bunDemoOrigin to the configured Bun demo server origin");
    await use(bunDemoOrigin);
  },
});
