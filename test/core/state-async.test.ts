import { describe, expect, it } from 'bun:test';
import { batch, Derived, State, Stateful, StateFeedbackError, StateHook, StateLoaded, StateEffect, DisposalScope } from '../../src';

function gate() { let release!: () => void; const promise = new Promise<void>(resolve => { release = resolve; }); return { promise, release }; }

describe('state async contracts', () => {
  it('flush waits for hooks and loaded callbacks and batching publishes final values', async () => {
    const state = State(0); const seen: number[] = []; const loaded: number[] = [];
    const waiting = gate();
    const stop = await StateHook<[number]>(async value => { await waiting.promise; seen.push(value); }, [state]);
    const done = await StateLoaded<[number]>(value => { loaded.push(value); }, [state]);
    batch(() => { state.value = 1; batch(() => { state.value = 2; }); state.value = 3; });
    expect(state.value).toBe(3); expect(seen).toEqual([]);
    let finished = false; const flush = state.flush().then(() => { finished = true; });
    await Promise.resolve(); expect(finished).toBe(false);
    waiting.release(); await flush;
    expect(seen).toEqual([3]); expect(loaded).toEqual([3]);
    stop(); done();
  });

  it('coalesces duplicate work and publishes nested batches once per source', async () => {
    const first = State(0); const second = State(0);
    const firstTrace: number[] = []; const secondTrace: number[] = [];
    const stopFirst = await StateHook<[number]>(value => { firstTrace.push(value); }, [first]);
    const stopSecond = await StateHook<[number]>(value => { secondTrace.push(value); }, [second]);
    try {
      batch(() => {
        first.value = 1; first.value = 2;
        batch(() => { second.value = 1; second.value = 2; first.value = 3; });
        second.value = 3;
      });
      await Promise.all([first.flush(), second.flush()]);
      expect(firstTrace).toEqual([3]);
      expect(secondTrace).toEqual([3]);
    } finally { stopFirst(); stopSecond(); }
  });

  it('dispatches queued state after a batch callback throws and remains usable', async () => {
    const state = State(0); const trace: number[] = [];
    const stop = await StateHook<[number]>(value => { trace.push(value); }, [state]);
    try {
      expect(() => batch(() => { state.value = 1; throw new Error('batch failed'); })).toThrow('batch failed');
      await state.flush();
      expect(trace).toEqual([1]);

      state.value = 2;
      await state.flush();
      expect(trace).toEqual([1, 2]);
    } finally { stop(); }
  });

  it('reports a hook failure once and recovers for later updates', async () => {
    const errors: unknown[] = []; const state = State(0, { onError: error => errors.push(error) });
    const attempts: number[] = [];
    const stop = await StateHook<[number]>(async value => { attempts.push(value); if (value === 1) throw new Error('hook failed'); }, [state]);
    const other: number[] = []; const stopOther = await StateHook<[number]>(value => { other.push(value); }, [state]);
    try {
      state.value = 1;
      await expect(state.flush()).rejects.toThrow('hook failed');
      expect(errors).toHaveLength(1); expect(other).toEqual([1]);
      await state.flush();

      state.value = 2;
      await state.flush();
      expect(attempts).toEqual([1, 2]);
      expect(other).toEqual([1, 2]);
      expect(errors).toHaveLength(1);
    } finally { stop(); stopOther(); }
  });

  it('settles finite effect feedback and permits later updates', async () => {
    const state = State(0); const trace: number[] = [];
    const stop = await StateEffect<[number]>((_update, value) => {
      trace.push(value);
      if (value < 3) state.value = value + 1;
    }, [state], { init: true });
    try {
      await state.flush();
      expect(state.value).toBe(3);
      expect(trace).toEqual([0, 1, 2, 3]);

      state.value = 4;
      await state.flush();
      expect(trace).toEqual([0, 1, 2, 3, 4]);
    } finally { stop(); }
  });

  it('limits opt-in synchronous feedback, reports once, and recovers after quiescence', async () => {
    const errors: unknown[] = [];
    const state = State(0, { feedbackLimit: 3, onError: error => errors.push(error) });
    const trace: number[] = [];
    const stop = await StateHook<[number]>(value => {
      trace.push(value);
      if (value < 10) state.value = value + 1;
    }, [state]);
    try {
      state.value = 1;
      await expect(state.flush()).rejects.toBeInstanceOf(StateFeedbackError);
      expect(trace).toEqual([1, 2, 3]);
      expect(state.value).toBe(4);
      expect(errors).toHaveLength(1);
      expect(errors[0]).toBeInstanceOf(StateFeedbackError);
      await state.flush();

      state.value = 20;
      await state.flush();
      expect(trace).toEqual([1, 2, 3, 20]);
      expect(errors).toHaveLength(1);
    } finally { stop(); }
  });

  it('caps native updated listeners before dispatch and recovers for later updates', async () => {
    const errors: unknown[] = [];
    const state = new Stateful(0, { feedbackLimit: 2, onError: error => errors.push(error) });
    const trace: number[] = [];
    state.addEventListener('updated', event => {
      const value = (event as CustomEvent<number>).detail;
      trace.push(value);
      if (value < 10) state.value = value + 1;
    });

    state.value = 1;
    expect(state.value).toBe(3);
    expect(trace).toEqual([1, 2]);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toBeInstanceOf(StateFeedbackError);
    await expect(state.flush()).rejects.toBeInstanceOf(StateFeedbackError);
    await state.flush();

    state.value = 20;
    await state.flush();
    expect(trace).toEqual([1, 2, 20]);
    expect(errors).toHaveLength(1);
  });

  it('limits asynchronous feedback and rejects invalid feedback limits at construction', async () => {
    for (const feedbackLimit of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => State(0, { feedbackLimit })).toThrow(RangeError);
    }

    const errors: unknown[] = [];
    const state = State(0, { feedbackLimit: 2, onError: error => errors.push(error) });
    const trace: number[] = [];
    const stop = await StateEffect<[number]>(async (update, value) => {
      trace.push(value);
      await Promise.resolve();
      if (update.isCurrent() && value < 10) state.value = value + 1;
    }, [state]);
    try {
      state.value = 1;
      await expect(state.flush()).rejects.toBeInstanceOf(StateFeedbackError);
      expect(trace).toEqual([1, 2]);
      expect(state.value).toBe(3);
      expect(errors).toHaveLength(1);
      await state.flush();

      state.value = 20;
      await state.flush();
      expect(trace).toEqual([1, 2, 20]);
    } finally { stop(); }
  });

  it('recomputes only from declared sources', async () => {
    const declared = State(1); const incidental = State(10);
    const derived = await Derived([declared], value => value + incidental.value);
    const seen: number[] = [];
    const stop = await StateHook<[number]>(value => { seen.push(value); }, [derived]);
    try {
      incidental.value = 20;
      await Promise.all([incidental.flush(), derived.flush()]);
      expect(derived.value).toBe(11);
      expect(seen).toEqual([]);

      declared.value = 2;
      await derived.flush();
      expect(derived.value).toBe(22);
      expect(seen).toEqual([22]);
    } finally { stop(); derived.dispose(); }
  });
  it('supersedes blocked work and aborts effects on scope disposal', async () => {
    const state = State(0); const scope = new DisposalScope(); const waiting = gate(); const committed: number[] = [];
    const contexts: AbortSignal[] = [];
    await StateEffect<[number]>(async (update, value) => {
      contexts.push(update.signal);
      if (value === 1) await waiting.promise;
      if (update.isCurrent()) committed.push(value);
    }, [state], { scope });
    state.value = 1; state.value = 2; await state.flush();
    expect(contexts[0]?.aborted).toBe(true); expect(committed).toEqual([2]);
    waiting.release(); await Promise.resolve(); expect(committed).toEqual([2]);
    scope.dispose(); expect(contexts[1]?.aborted).toBe(true);
    state.value = 3; await state.flush(); expect(committed).toEqual([2]);
  });
  it('removes partially installed hooks when initialization fails or signal aborts', async () => {
    const state = new Stateful(0); const abort = new AbortController();
    await expect(StateHook<[number]>(() => { throw new Error('init'); }, [state], { init: true })).rejects.toThrow('init');
    await StateHook<[number]>(() => {}, [state], { signal: abort.signal }); abort.abort();
    expect((state as unknown as { hooks: Map<string, unknown> }).hooks.size).toBe(0);
  });
});
