import { describe, expect, it } from "bun:test";
import { State, StateHook } from "../../src";

describe("explicit state subscription identity", () => {
  it("replaces a duplicate ID and makes stale cleanup harmless", async () => {
    const state = State(0);
    const trace: string[] = [];
    const stopFirst = await StateHook<[number]>(value => { trace.push(`first:${value}`); }, [state], { id: "shared" });
    const stopSecond = await StateHook<[number]>(value => { trace.push(`second:${value}`); }, [state], { id: "shared" });

    try {
      state.value = 1;
      await state.flush();
      expect(trace).toEqual(["second:1"]);

      stopFirst();
      state.value = 2;
      await state.flush();
      expect(trace).toEqual(["second:1", "second:2"]);

      stopSecond();
      state.value = 3;
      await state.flush();
      expect(trace).toEqual(["second:1", "second:2"]);
    } finally {
      stopFirst();
      stopSecond();
    }
  });
});
