import { afterEach, describe, expect, it } from "bun:test";
import { Stored } from "../../src/core/scope/stored";

describe("Stored development diagnostics", () => {
  const originalLog = console.log;
  const originalWarn = console.warn;
  afterEach(() => { console.log = originalLog; console.warn = originalWarn; });

  it("reports bind and update activity without keys or values", () => {
    const sentinelKey = "stored-secret-key-sentinel";
    const sentinelValue = "stored-secret-value-sentinel";
    const output: unknown[][] = [];
    console.log = (...args: unknown[]) => { output.push(args); };
    console.warn = (...args: unknown[]) => { output.push(args); };
    const stored = new Stored({ [sentinelKey]: undefined, settings: { theme: "light" } }, { dev: true });

    stored.bind({ [sentinelKey]: sentinelValue });
    stored.bind({ [sentinelKey]: "replacement" });
    stored.set("settings", "theme", sentinelValue);

    expect(output).toEqual([
      ["[Stored] bound"],
      ["[Stored] bind skipped"],
      ["[Stored] updated"],
    ]);
    expect(JSON.stringify(output)).not.toContain(sentinelKey);
    expect(JSON.stringify(output)).not.toContain(sentinelValue);
    expect(stored.safe(sentinelKey)).toBe(sentinelValue);
  });
});
