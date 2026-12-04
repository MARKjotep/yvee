import { expect, it } from "bun:test";
import { Derived, State, batch } from "../../src";

function random(seed: number) {
  let value = seed >>> 0;
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 0x1_0000_0000;
  };
}

it("keeps seeded state chains and fan-out coherent through batched writes and disposal", async () => {
  const seed = 0x51a7e;
  const next = random(seed);
  const sources = Array.from({ length: 16 }, (_, index) => State(index));
  const fanout = await Promise.all(sources.map((source, index) =>
    Derived([source], value => value * (index + 1))));
  const pairs = await Promise.all(Array.from({ length: 8 }, (_, index) =>
    Derived([fanout[index * 2]!, fanout[index * 2 + 1]!], (left, right) => left + right)));
  let rootCalculations = 0;
  const root = await Derived(pairs, (...values) => {
    rootCalculations++;
    return values.reduce((sum, value) => sum + value, 0);
  });
  const baseline = root.value;

  for (let step = 0; step < 120; step++) {
    const edits = 1 + Math.floor(next() * 5);
    const changed = new Set<number>();
    batch(() => {
      for (let edit = 0; edit < edits; edit++) {
        const index = Math.floor(next() * sources.length);
        changed.add(index);
        sources[index]!.value = Math.floor(next() * 2001) - 1000;
      }
    });
    await root.flush();
    const expected = sources.reduce((sum, source, index) => sum + source.value * (index + 1), 0);
    expect(root.value).toBe(expected);
    expect(changed.size).toBeGreaterThan(0);
  }

  for (const derived of [root, ...pairs, ...fanout]) derived.dispose();
  const last = root.value;
  const calculationsAfterDispose = rootCalculations;
  batch(() => { for (const source of sources) source.value++; });
  await Promise.all(sources.map(source => source.flush()));
  expect(root.value).toBe(last);
  expect(rootCalculations).toBe(calculationsAfterDispose);
  expect(baseline).toBe(1360);
  expect(rootCalculations).toBeGreaterThan(1);
});
