import { describe, expect, it } from "bun:test";
import { Page, type RegionLoader } from "../../src/yvee/pages/page";
import {
  defaultViewFor,
  regionLevel,
  regionLevelIds,
  regionTree,
  type RegionChromeLoader,
} from "../../src/yvee/routing/region-tree";

describe("regionTree hostile identifiers", () => {
  it("keeps __proto__ loaders and level metadata as own keys", async () => {
    const plain: RegionLoader = async () => ({ default: () => "plain" });
    const chrome: RegionChromeLoader = async () => ({
      default: ({ outlet }) => `chrome:${String(outlet)}`,
    });
    const entries = Object.fromEntries([
      ["plain", plain],
      ["__proto__", regionLevel({
        chrome,
        views: { overview: async () => ({ default: () => "overview" }) },
      })],
    ]);

    const tree = regionTree(entries);

    expect(Object.getPrototypeOf(tree)).toBe(Object.prototype);
    expect(Object.hasOwn(tree, "__proto__")).toBe(true);
    expect(Object.keys(tree)).toEqual(["plain", "__proto__", "__proto__/overview"]);
    expect(Object.getOwnPropertyDescriptor(tree, "__proto__")?.enumerable).toBe(true);
    expect(tree.plain).toBe(plain);
    expect(regionLevelIds(tree)).toEqual(["__proto__"]);
    expect(defaultViewFor(tree, "__proto__")).toBe("overview");
    expect(defaultViewFor(tree, "toString")).toBeUndefined();

    const module = await tree["__proto__"]!();
    const output = await module.default({
      page: new Page(),
      cache: { get: () => undefined, set: () => {} },
    });
    expect(output).toBe("chrome:overview");
  });
});
