import { describe, expect, it } from "bun:test";
import { assignStateForRouteCommit, registerRendererState, Stateful } from "../../src/core/state/stateful.core";
import type { Elements } from "@/core/util/element.core";

const node = {} as Elements;
function gate() { let release!: () => void; const promise = new Promise<void>(resolve => { release = resolve; }); return { promise, release }; }

describe("renderer-owned state registrations", () => {
  it("keeps exact same-ID registrations independent and catches a paused handle up once", async () => {
    const state = new Stateful(0);
    const seen: string[] = [];
    const previous = registerRendererState(state, { element: node, phase: "update", callback: value => { seen.push(`old:${value}`); } });
    const replacement = registerRendererState(state, { element: node, phase: "update", callback: value => { seen.push(`new:${value}`); } });
    previous.pause();
    state.value = 1;
    await state.flush();
    expect(seen).toEqual(["new:1"]);
    previous.resume();
    await state.flush();
    expect(seen).toEqual(["new:1", "old:1"]);
    await Promise.resolve();
    await state.flush();
    expect(seen).toEqual(["new:1", "old:1"]);
    previous.retire(); previous.retire(); replacement.retire();
  });

  it("aborts an awaited registration epoch so peers and flush are not held by late work", async () => {
    const state = new Stateful(0);
    const waiting = gate();
    let currentDuringWait = false;
    const cancelled = registerRendererState(state, { element: node, phase: "update", callback: async (_value, update) => {
      currentDuringWait = update.isCurrent();
      await waiting.promise;
      currentDuringWait = update.isCurrent();
    } });
    const peer: number[] = [];
    const other = registerRendererState(state, { element: node, phase: "update", callback: value => { peer.push(value); } });
    state.value = 1;
    expect(currentDuringWait).toBe(true);
    cancelled.pause();
    await state.flush();
    expect(peer).toEqual([1]);
    expect(currentDuringWait).toBe(true);
    waiting.release();
    await Promise.resolve(); await Promise.resolve();
    expect(currentDuringWait).toBe(false);
    cancelled.retire(); other.retire();
  });

  it("skips only the exact preinstalled content handle for its emitted revision", async () => {
    const state = new Stateful(0, { equals: false });
    const trace: string[] = [];
    const candidate = registerRendererState(state, { element: node, phase: "update", callback: value => { trace.push(`candidate:${value}`); } });
    const previous = registerRendererState(state, { element: node, phase: "update", callback: value => { trace.push(`previous:${value}`); } });
    const loaded = registerRendererState(state, { element: node, phase: "loaded", callback: value => { trace.push(`loaded:${value}`); } });
    const stopHook = await state.hook(() => { trace.push("hook"); })("hook");
    const stopLoaded = state.loaded(() => { trace.push("public-loaded"); })("loaded");
    state.addEventListener("updated", () => trace.push("public-updated"));

    const notify = assignStateForRouteCommit(state, 1, [candidate]);
    expect(state.value).toBe(1);
    expect(trace).toEqual([]);
    notify(); notify();
    await state.flush();
    expect(trace).toEqual(["hook", "public-updated", "previous:1", "public-loaded", "loaded:1"]);

    state.value = 1; // equals:false is a new, unsuppressed revision.
    await state.flush();
    expect(trace.slice(-6)).toEqual(["hook", "public-updated", "candidate:1", "previous:1", "public-loaded", "loaded:1"]);
    stopHook(); stopLoaded(); candidate.retire(); previous.retire(); loaded.retire();
  });

  it("drops a delayed skip when a newer assignment supersedes its reservation", async () => {
    const state = new Stateful(0);
    const seen: number[] = [];
    const handle = registerRendererState(state, { element: node, phase: "update", callback: value => { seen.push(value); } });
    const notify = assignStateForRouteCommit(state, 1, [handle]);
    state.value = 2;
    notify();
    await state.flush();
    expect(seen).toEqual([2]);
    handle.retire();
  });

  it("runs catch-up from a skipped route revision at the latest state value", async () => {
    const state = new Stateful(0);
    const seen: number[] = [];
    const handle = registerRendererState(state, { element: node, phase: "update", paused: true, callback: value => { seen.push(value); } });
    const notify = assignStateForRouteCommit(state, 1, [handle]);
    notify();
    await state.flush();
    state.value = 2;
    await state.flush();
    handle.resume();
    await Promise.resolve(); await state.flush();
    expect(seen).toEqual([2]);
    handle.retire();
  });

  it("does not carry a route skip into a reentrant newer notification", async () => {
    const state = new Stateful(0);
    const seen: number[] = [];
    const handle = registerRendererState(state, { element: node, phase: "update", callback: value => { seen.push(value); } });
    const notify = assignStateForRouteCommit(state, 1, [handle]);
    let reentered = false;
    state.addEventListener("updated", () => {
      if (!reentered) { reentered = true; state.value = 2; }
    });
    notify();
    await state.flush();
    expect(seen).toEqual([2]);
    handle.retire();
  });

  it("observes rejection after retirement without reporting a stale failure", async () => {
    const errors: unknown[] = [];
    const state = new Stateful(0, { onError: error => errors.push(error) });
    let reject!: (error: Error) => void;
    const late = new Promise<void>((_resolve, rejectPromise) => { reject = rejectPromise; });
    const handle = registerRendererState(state, { element: node, phase: "update", callback: () => late });
    state.value = 1;
    handle.retire(); handle.retire();
    await state.flush();
    reject(new Error("stale"));
    await Promise.resolve(); await Promise.resolve();
    expect(errors).toEqual([]);
  });
});
