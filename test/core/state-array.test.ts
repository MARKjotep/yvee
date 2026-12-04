import { describe, expect, it } from 'bun:test';
import { State, StateHook } from '../../src';

describe('State with ordinary arrays', () => {
  it('does not notify for in-place mutations or iteration, but does notify on replacement', async () => {
    const state = State([3, 1, 2]);
    const seen: number[][] = [];
    const stop = await StateHook<[number[]]>(value => {
      seen.push([...value]);
    }, [state]);

    try {
      expect([...state.value]).toEqual([3, 1, 2]);
      await state.flush();
      expect(seen).toEqual([]);

      state.value.push(4);
      await state.flush();
      expect(state.value).toEqual([3, 1, 2, 4]);
      expect(seen).toEqual([]);

      state.value.splice(1, 1, 5);
      await state.flush();
      expect(state.value).toEqual([3, 5, 2, 4]);
      expect(seen).toEqual([]);

      state.value.sort((left, right) => left - right);
      await state.flush();
      expect(state.value).toEqual([2, 3, 4, 5]);
      expect(seen).toEqual([]);

      state.value.reverse();
      await state.flush();
      expect(state.value).toEqual([5, 4, 3, 2]);
      expect(seen).toEqual([]);

      state.value[1] = 8;
      await state.flush();
      expect(state.value).toEqual([5, 8, 3, 2]);
      expect(seen).toEqual([]);

      const replacement = [9, 6];
      state.value = replacement;
      await state.flush();
      expect(seen).toEqual([[9, 6]]);
      expect(state.value).toBe(replacement);
    } finally {
      stop();
    }
  });
});
