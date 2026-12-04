import { expect, it } from "bun:test";
import { Derived, State, StateHook } from "../../src";

it("counts state invalidations, derived work, and fixture result allocations", async () => {
  const source = State(1);
  const unrelatedSource = State(10);
  let changedCalculations = 0;
  // Counts only the explicit result object created by this fixture callback;
  // it does not observe JavaScript engine or framework-internal allocations.
  let changedResultAllocations = 0;
  let unrelatedCalculations = 0;

  const changed = await Derived([source], value => {
    changedCalculations++;
    changedResultAllocations++;
    return { value, label: `value:${value}` };
  });
  const unrelated = await Derived([unrelatedSource], value => {
    unrelatedCalculations++;
    return value * 2;
  });

  let sourceInvalidations = 0;
  let changedInvalidations = 0;
  const stopSource = await StateHook<[number]>(() => { sourceInvalidations++; }, [source]);
  const stopChanged = await StateHook<[{ value: number; label: string }]>(() => { changedInvalidations++; }, [changed]);

  try {
    expect(changedCalculations).toBe(1);
    expect(changedResultAllocations).toBe(1);
    expect(unrelatedCalculations).toBe(1);

    const beforeEqual = {
      sourceInvalidations, changedInvalidations, changedCalculations,
      changedResultAllocations, unrelatedCalculations,
    };
    source.value = 1;
    await Promise.all([changed.flush(), unrelated.flush()]);
    const equalDelta = {
      sourceInvalidations: sourceInvalidations - beforeEqual.sourceInvalidations,
      changedInvalidations: changedInvalidations - beforeEqual.changedInvalidations,
      changedCalculations: changedCalculations - beforeEqual.changedCalculations,
      fixtureResultAllocations: changedResultAllocations - beforeEqual.changedResultAllocations,
      unrelatedCalculations: unrelatedCalculations - beforeEqual.unrelatedCalculations,
    };
    expect(equalDelta).toEqual({
      sourceInvalidations: 0, changedInvalidations: 0, changedCalculations: 0,
      fixtureResultAllocations: 0, unrelatedCalculations: 0,
    });

    const beforeChanged = {
      sourceInvalidations, changedInvalidations, changedCalculations,
      changedResultAllocations, unrelatedCalculations,
    };
    source.value = 2;
    await Promise.all([changed.flush(), unrelated.flush()]);
    const changedDelta = {
      sourceInvalidations: sourceInvalidations - beforeChanged.sourceInvalidations,
      changedInvalidations: changedInvalidations - beforeChanged.changedInvalidations,
      changedCalculations: changedCalculations - beforeChanged.changedCalculations,
      fixtureResultAllocations: changedResultAllocations - beforeChanged.changedResultAllocations,
      unrelatedCalculations: unrelatedCalculations - beforeChanged.unrelatedCalculations,
    };
    expect(changed.value).toEqual({ value: 2, label: "value:2" });
    expect(changedDelta).toEqual({
      sourceInvalidations: 1, changedInvalidations: 1, changedCalculations: 1,
      fixtureResultAllocations: 1, unrelatedCalculations: 0,
    });

    console.log("State observability counters (equal update / changed update):", {
      equalDelta,
      changedDelta,
      totals: { sourceInvalidations, changedInvalidations, changedCalculations, fixtureResultAllocations: changedResultAllocations, unrelatedCalculations },
    });
  } finally {
    stopSource();
    stopChanged();
    unrelated.dispose();
    changed.dispose();
  }
});
