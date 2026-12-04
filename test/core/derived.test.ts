import { expect, it } from "bun:test";
import { Derived, State, StateHook, batch, DisposalScope } from "../../src";

it("derives explicit dependencies, batches final values and supports chains", async () => {
  const a = State(1); const b = State(2);
  const sum = await Derived([a, b], (a, b) => a + b);
  const label = await Derived([sum], value => `Total ${value}`);
  const seen: number[] = [];
  const stop = await StateHook<[number]>(value => { seen.push(value); }, [sum]);
  batch(() => { a.value = 3; b.value = 4; });
  await label.flush();
  expect(sum.value).toBe(7); expect(label.value).toBe("Total 7"); expect(seen).toEqual([7]);
  stop(); label.dispose(); sum.dispose();
});

it("keeps diamonds, nested branches and independent roots coherent", async () => {
  const left = State(1); const right = State(2);
  const independentLeft = State(10); const independentRight = State(20);
  const shared = await Derived([left, right], (a, b) => a + b);
  const doubled = await Derived([shared], value => value * 2);
  const offset = await Derived([shared], value => value + 5);
  const nested = await Derived([offset], value => value * 3);
  const independentLeftValue = await Derived([independentLeft], value => value + 1);
  const independentRightValue = await Derived([independentRight], value => value * 2);
  const doubledSeen: number[] = []; const nestedSeen: number[] = [];
  const independentLeftSeen: number[] = []; const independentRightSeen: number[] = [];
  const stopDoubled = await StateHook<[number]>(value => { doubledSeen.push(value); }, [doubled]);
  const stopNested = await StateHook<[number]>(value => { nestedSeen.push(value); }, [nested]);
  const stopIndependentLeft = await StateHook<[number]>(value => { independentLeftSeen.push(value); }, [independentLeftValue]);
  const stopIndependentRight = await StateHook<[number]>(value => { independentRightSeen.push(value); }, [independentRightValue]);

  try {
    batch(() => {
      left.value = 3; right.value = 4;
      independentLeft.value = 11; independentRight.value = 22;
    });
    await Promise.all([doubled.flush(), nested.flush(), independentLeftValue.flush(), independentRightValue.flush()]);

    expect(shared.value).toBe(7);
    expect(doubled.value).toBe(14);
    expect(nested.value).toBe(36);
    expect(doubledSeen).toEqual([14]);
    expect(nestedSeen).toEqual([36]);
    expect(independentLeftValue.value).toBe(12);
    expect(independentRightValue.value).toBe(44);
    expect(independentLeftSeen).toEqual([12]);
    expect(independentRightSeen).toEqual([44]);
  } finally {
    stopDoubled(); stopNested(); stopIndependentLeft(); stopIndependentRight();
    independentRightValue.dispose(); independentLeftValue.dispose();
    nested.dispose(); offset.dispose(); doubled.dispose(); shared.dispose();
  }
});

it("stops downstream recomputation after a derived dependency is disposed", async () => {
  const source = State(1);
  const upstream = await Derived([source], value => value + 1);
  const disposedBranch = await Derived([upstream], value => value * 2);
  let downstreamCalculations = 0;
  const downstream = await Derived([disposedBranch], value => {
    downstreamCalculations++;
    return value + 1;
  });
  const seen: number[] = [];
  const stop = await StateHook<[number]>(value => { seen.push(value); }, [downstream]);

  try {
    const initial = downstream.value;
    disposedBranch.dispose();
    source.value = 5;
    await downstream.flush();
    expect(upstream.value).toBe(6);
    expect(disposedBranch.value).toBe(4);
    expect(downstream.value).toBe(initial);
    expect(downstreamCalculations).toBe(1);
    expect(seen).toEqual([]);
  } finally {
    stop(); downstream.dispose(); disposedBranch.dispose(); upstream.dispose();
  }
});

it("reports calculation failures through source flush and retains the last valid result", async () => {
  const errors: unknown[] = [];
  const source = State(1, { onError: error => errors.push(error) });
  const derived = await Derived([source], value => { if (value === 2) throw new Error("calculation"); return value * 2; });
  source.value = 2;
  await expect(derived.flush()).rejects.toThrow("calculation");
  expect(errors).toHaveLength(1); expect(derived.value).toBe(2);
  source.value = 3; await derived.flush(); expect(derived.value).toBe(6);
  derived.dispose();
});

it("releases dependencies on scope disposal and rejects aborted initialization", async () => {
  const scope = new DisposalScope(); const source = State(2);
  const derived = await Derived([source], value => value * 2, { scope });
  scope.dispose(); source.value = 5; await derived.flush();
  expect(derived.value).toBe(4); derived.dispose();
  await expect(Derived([source], value => value, { scope })).rejects.toBeInstanceOf(DOMException);
});
