import { describe, expect, it } from "bun:test";
import { State } from "@/core/state/stateful.core";
import { Derived } from "@/core/state/derived.core";
import { encodeKeyedListKey, isKeyedList, keyed, type KeyedListSource } from "@/dom/render/keyed.dom";
import { planKeyedList } from "@/dom/render/keyed-plan.dom";
import type { DOM } from "@/dom/render/node.dom";

describe("keyed descriptor", () => {
  it("accepts mutable, readonly and awaited Derived arrays with inferred row values", async () => {
    const mutable = State([{ id: 1 }]);
    const readonlySource: KeyedListSource<{ id: number }> = State<readonly { id: number }[]>([{ id: 2 }]);
    const derived = await Derived([mutable], rows => rows as readonly { id: number }[]);
    const render = (source: KeyedListSource<{ id: number }>) => keyed(source, {
      key: row => row.id,
      render: ({ item, index }): DOM => {
        const id: number = item.value.id;
        const position: number = index.value;
        return { tag: `${id}:${position}` } as DOM;
      },
    });
    expect(isKeyedList(render(mutable))).toBe(true);
    expect(isKeyedList(render(readonlySource))).toBe(true);
    expect(isKeyedList(render(derived))).toBe(true);
    derived.dispose();
  });

  it("rejects structural source lookalikes and invalid or duplicate keys", () => {
    const lookalike = { value: [], clone: [], flush: async () => {} } as unknown as KeyedListSource<never>;
    expect(() => keyed(lookalike, { key: () => 1, render: () => ({}) as DOM })).toThrow(TypeError);
    expect(() => planKeyedList([], [Number.NaN])).toThrow(TypeError);
    expect(() => planKeyedList([], ["x", "x"])).toThrow(/Duplicate/);
    expect(() => planKeyedList([], [Infinity])).toThrow(TypeError);
  });

  it("encodes exact UTF-16 strings, key types and normalized signed zero", () => {
    expect(encodeKeyedListKey("")).toBe("s");
    expect(encodeKeyedListKey("\u0000A")).toBe("s00000041");
    expect(encodeKeyedListKey("\ud800")).toBe("sd800");
    expect(encodeKeyedListKey(1)).toBe("n1");
    expect(encodeKeyedListKey("1")).toBe("s0031");
    expect(encodeKeyedListKey(-0)).toBe("n0");
    expect(encodeKeyedListKey(0)).toBe("n0");
    expect(encodeKeyedListKey(1e-7)).toBe("n1e-7");
  });
});

describe("keyed list planner", () => {
  it("matches a reference for all permutations through six keys", () => {
    for (let size = 0; size <= 6; size++) {
      const original = Array.from({ length: size }, (_, i) => i);
      for (const order of permutations(original)) {
        const plan = planKeyedList(original, order);
        expect(plan.nextOrder).toEqual(order);
        expect(plan.nextOrder).not.toBe(order);
        expect(plan.matchedKeys).toEqual(order);
        expect(plan.addedKeys).toEqual([]);
        expect(plan.removedKeys).toEqual([]);
        expect(plan.stationaryIndices.length).toBe(referenceLis(order.map(key => original.indexOf(key))));
        expect(isIncreasing(plan.stationaryIndices.map(index => original.indexOf(order[index]!)))).toBe(true);
        const same = planKeyedList(order, order);
        expect(same.stationaryIndices).toEqual(order.map((_, index) => index));
      }
    }
  });

  it("preserves every required retained anchor across all permutations and rotations", () => {
    for (let size = 1; size <= 6; size++) {
      const original = Array.from({ length: size }, (_, i) => i);
      for (const order of permutations(original)) {
        for (const anchor of original) {
          const plan = planKeyedList(original, order, anchor);
          const anchorIndex = order.indexOf(anchor);
          expect(plan.stationaryIndices).toContain(anchorIndex);
          const oldPositions = plan.stationaryIndices.map(index => original.indexOf(order[index]!));
          expect(isIncreasing(oldPositions)).toBe(true);
          expect(oldPositions.length).toBe(referenceLisContaining(order.map(key => original.indexOf(key)), anchorIndex));
        }
      }
    }
  });

  it("uses Map equality for key identity and computes additions/removals in order", () => {
    const plan = planKeyedList([0, 1, "1", "gone"], [-0, "1", 2]);
    expect(plan.matchedKeys).toEqual([-0, "1"]);
    expect(plan.removedKeys).toEqual([1, "gone"]);
    expect(plan.addedKeys).toEqual([2]);
    expect(plan.nextOrder).toEqual([-0, "1", 2]);
    expect(Object.isFrozen(plan)).toBe(true);
    expect(Object.isFrozen(plan.nextOrder)).toBe(true);
  });
});

function permutations<T>(items: readonly T[]): T[][] {
  if (items.length <= 1) return [[...items]];
  const result: T[][] = [];
  items.forEach((item, index) => {
    const rest = [...items.slice(0, index), ...items.slice(index + 1)];
    for (const suffix of permutations(rest)) result.push([item, ...suffix]);
  });
  return result;
}

function isIncreasing(values: readonly number[]): boolean {
  return values.every((value, index) => index === 0 || values[index - 1]! < value);
}

function referenceLis(values: readonly number[]): number {
  let best = 0;
  for (let mask = 0; mask < 2 ** values.length; mask++) {
    const subsequence = values.filter((_, index) => mask & 1 << index);
    if (isIncreasing(subsequence)) best = Math.max(best, subsequence.length);
  }
  return best;
}

function referenceLisContaining(values: readonly number[], requiredIndex: number): number {
  let best = 0;
  for (let mask = 0; mask < 2 ** values.length; mask++) {
    if (!(mask & 1 << requiredIndex)) continue;
    const subsequence = values.filter((_, index) => mask & 1 << index);
    if (isIncreasing(subsequence)) best = Math.max(best, subsequence.length);
  }
  return best;
}
