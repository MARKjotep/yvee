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

  it('makes assignments synchronous and drains hooks in registration order before loaded hooks', async () => {
    const state = State(0);
    const trace: string[] = [];
    const waiting = gate();
    const stopFirst = await StateHook<[number]>(async value => {
      trace.push(`first:start:${value}`);
      if (value === 1) await waiting.promise;
      trace.push(`first:end:${value}`);
    }, [state]);
    const stopSecond = await StateHook<[number]>(value => { trace.push(`second:${value}`); }, [state]);
    const stopLoaded = await StateLoaded<[number]>(value => { trace.push(`loaded:${value}`); }, [state]);
    try {
      state.value = 1;
      expect(state.value).toBe(1);
      expect(trace).toEqual(['first:start:1']);

      const flushed = state.flush();
      await Promise.resolve();
      expect(trace).toEqual(['first:start:1']);
      waiting.release();
      await flushed;
      expect(trace).toEqual(['first:start:1', 'first:end:1', 'second:1', 'loaded:1']);
    } finally { stopFirst(); stopSecond(); stopLoaded(); }
  });

  it('coalesces duplicate work and publishes nested batches once per source', async () => {
    const first = State(0); const second = State(0);
    const firstTrace: number[] = []; const secondTrace: number[] = [];
    const order: string[] = [];
    const stopFirst = await StateHook<[number]>(value => { firstTrace.push(value); }, [first]);
    const stopSecond = await StateHook<[number]>(value => { secondTrace.push(value); }, [second]);
    const stopOrderFirst = await StateHook<[number]>(value => { order.push(`first:${value}`); }, [first]);
    const stopOrderSecond = await StateHook<[number]>(value => { order.push(`second:${value}`); }, [second]);
    try {
      batch(() => {
        second.value = 1; second.value = 2;
        batch(() => { first.value = 1; first.value = 2; second.value = 3; });
        second.value = 3;
        expect(first.value).toBe(2);
        expect(second.value).toBe(3);
        expect(order).toEqual([]);
      });
      await Promise.all([first.flush(), second.flush()]);
      expect(firstTrace).toEqual([2]);
      expect(secondTrace).toEqual([3]);
      expect(order).toEqual(['second:3', 'first:2']);
    } finally { stopFirst(); stopSecond(); stopOrderFirst(); stopOrderSecond(); }
  });

  it('preserves a valid reentrant update while draining a batch', async () => {
    const state = State(0);
    const trace: number[] = [];
    const stop = await StateHook<[number]>(value => {
      trace.push(value);
      if (value === 1) state.value = 2;
    }, [state]);
    try {
      batch(() => {
        state.value = 1;
        state.value = 1;
      });
      await state.flush();
      expect(state.value).toBe(2);
      expect(trace).toEqual([1, 2]);
    } finally { stop(); }
  });

  it('does not wait for promises started by native updated listeners', async () => {
    const state = new Stateful(0);
    const waiting = gate();
    let nativeFinished = false;
    state.addEventListener('updated', () => {
      void waiting.promise.then(() => { nativeFinished = true; });
    });

    state.value = 1;
    await state.flush();
    expect(nativeFinished).toBe(false);
    waiting.release();
    await waiting.promise;
    await Promise.resolve();
    expect(nativeFinished).toBe(true);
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

  it('keeps state failures in the error API but omits them from default console output', async () => {
    const sentinel = 'state-secret-sentinel';
    const failure = new Error(sentinel);
    const errors: unknown[] = [];
    const state = State(0, { onError: error => errors.push(error) });
    const stop = await StateHook<[number]>(() => { throw failure; }, [state]);
    const originalError = console.error;
    const logged: unknown[][] = [];
    console.error = (...args: unknown[]) => { logged.push(args); };
    try {
      state.value = 1;
      await expect(state.flush()).rejects.toBe(failure);
      expect(errors).toEqual([failure]);
      expect(logged).toEqual([]);
    } finally { stop(); console.error = originalError; }

    const defaultState = State(0);
    const stopDefault = await StateHook<[number]>(() => { throw failure; }, [defaultState]);
    console.error = (...args: unknown[]) => { logged.push(args); };
    try {
      defaultState.value = 1;
      await expect(defaultState.flush()).rejects.toBe(failure);
      expect(logged).toEqual([['Yvee state update failed']]);
      expect(JSON.stringify(logged)).not.toContain(sentinel);
    } finally { stopDefault(); console.error = originalError; }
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

  it('keeps declared sources subscribed when a conditional branch is inactive', async () => {
    const useLeft = State(false);
    const left = State(1);
    const right = State(10);
    const seen: number[] = [];
    const derived = await Derived([useLeft, left, right], (enabled, a, b) => enabled ? a : b);
    const stop = await StateHook<[number]>(value => { seen.push(value); }, [derived]);
    try {
      left.value = 2;
      await derived.flush();
      expect(derived.value).toBe(10);
      expect(seen).toEqual([]);

      useLeft.value = true;
      await derived.flush();
      expect(derived.value).toBe(2);
      expect(seen).toEqual([2]);

      right.value = 11;
      await derived.flush();
      expect(derived.value).toBe(2);
      expect(seen).toEqual([2]);
    } finally {
      stop();
      derived.dispose();
    }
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

  it('skips a later subscriber disposed during the same notification drain', async () => {
    const state = State(0);
    const trace: string[] = [];
    let stopLater!: () => void;
    const stopEarlier = await StateHook<[number]>(() => {
      trace.push('earlier');
      stopLater();
    }, [state]);
    stopLater = await StateHook<[number]>(() => { trace.push('later'); }, [state]);
    try {
      state.value = 1;
      await state.flush();
      expect(trace).toEqual(['earlier']);
    } finally {
      stopEarlier();
      stopLater();
    }
  });

  it('makes manual hook cleanup idempotent and allows a fresh subscription', async () => {
    const state = State(0);
    const seen: number[] = [];
    const firstStop = await StateHook<[number]>(value => { seen.push(value); }, [state]);
    state.value = 1;
    await state.flush();
    firstStop();
    firstStop();

    state.value = 2;
    await state.flush();
    expect(seen).toEqual([1]);

    const secondStop = await StateHook<[number]>(value => { seen.push(value); }, [state]);
    state.value = 3;
    await state.flush();
    secondStop();
    secondStop();
    state.value = 4;
    await state.flush();
    expect(seen).toEqual([1, 3]);
  });

  it('releases an aborted controller on unsubscribe and supports pending-work relisten', async () => {
    const state = new Stateful(0);
    const waiting = gate();
    const signals: AbortSignal[] = [];
    const stopFirst = await state.hook(async update => {
      signals.push(update.signal);
      if (signals.length === 1) await waiting.promise;
    })('first');

    state.value = 1;
    const controller = (state as unknown as { controller: AbortController }).controller;
    stopFirst();

    expect(controller.signal).toBe(signals[0]);
    expect(signals[0]?.aborted).toBe(true);
    expect((state as unknown as { controller: AbortController }).controller).not.toBe(controller);
    await state.flush();

    const stopSecond = await state.hook(update => { signals.push(update.signal); })('second');
    state.value = 2;
    await state.flush();

    expect(signals).toHaveLength(2);
    expect(signals[1]?.aborted).toBe(false);
    waiting.release();
    stopSecond();
  });

  it('keeps a synchronous abort-listener relisten alive after the stale stop is called again', async () => {
    const state = new Stateful(0);
    const firstStop = state.listen();
    const firstController = (state as unknown as { controller: AbortController }).controller;
    let freshStop!: () => void;
    firstController.signal.addEventListener('abort', () => { freshStop = state.listen(); }, { once: true });

    firstStop();
    const freshController = (state as unknown as { controller: AbortController }).controller;
    expect(freshStop).toBe(state.listen());
    expect(freshController.signal.aborted).toBe(false);

    firstStop();
    expect(freshStop).toBe(state.listen());
    expect((state as unknown as { controller: AbortController }).controller).toBe(freshController);
    expect(freshController.signal.aborted).toBe(false);

    const seen: number[] = [];
    const stopHook = await state.hook(() => { seen.push(state.value); })('after-relisten');
    state.value = 1;
    await state.flush();
    expect(seen).toEqual([1]);
    stopHook();
  });

  it('aborts a failed effect run and accepts later updates', async () => {
    const state = State(0, { onError: () => {} });
    const signals: AbortSignal[] = [];
    const seen: number[] = [];
    const stop = await StateEffect<[number]>((update, value) => {
      signals.push(update.signal);
      seen.push(value);
      if (value === 1) throw new Error('effect failed');
    }, [state]);
    try {
      state.value = 1;
      await expect(state.flush()).rejects.toThrow('effect failed');
      expect(signals[0]?.aborted).toBe(true);

      state.value = 2;
      await state.flush();
      expect(seen).toEqual([1, 2]);
      expect(signals[1]?.aborted).toBe(false);
    } finally { stop(); }
  });

  it('removes partially installed hooks when initialization fails or signal aborts', async () => {
    const state = new Stateful(0); const abort = new AbortController();
    await expect(StateHook<[number]>(() => { throw new Error('init'); }, [state], { init: true })).rejects.toThrow('init');
    await StateHook<[number]>(() => {}, [state], { signal: abort.signal }); abort.abort();
    expect((state as unknown as { hooks: Map<string, unknown> }).hooks.size).toBe(0);
  });
});
