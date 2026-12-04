import {
  StateHook,
  Stateful
} from "./index-219tanew.js";

// src/core/state/derived.core.ts
async function Derived(states, compute, options = {}) {
  options.signal?.throwIfAborted();
  options.scope?.signal.throwIfAborted();
  const calculate = () => {
    const value = compute(...states.map((state) => state.value));
    if (value != null && typeof value.then === "function") {
      Promise.resolve(value).catch(() => {});
      throw new TypeError("Derived calculations must be synchronous; use StateEffect for async work.");
    }
    return value;
  };
  const state = new Stateful(calculate(), options);
  const flushOwn = state.flush.bind(state);
  let disposed = false;
  const stop = await StateHook(async () => {
    if (!disposed)
      state.value = calculate();
    await flushOwn();
  }, states, options);
  state.flush = async () => {
    await Promise.all(states.map((source) => source.flush()));
    await flushOwn();
  };
  const dispose = () => {
    disposed = true;
    stop();
  };
  options.scope?.defer(dispose);
  Object.defineProperty(state, "dispose", { value: dispose });
  return state;
}

export { Derived };
