import { validateKeyedListKeys, type KeyedListKey } from "./keyed.dom";

export interface KeyedListPlan {
  /** Immutable snapshot of the requested key order. */
  readonly nextOrder: readonly KeyedListKey[];
  readonly matchedKeys: readonly KeyedListKey[];
  readonly removedKeys: readonly KeyedListKey[];
  readonly addedKeys: readonly KeyedListKey[];
  /** Positions in nextOrder whose existing rows should remain stationary. */
  readonly stationaryIndices: readonly number[];
}

/**
 * Plan keyed identity changes and the retained rows that can stay in place.
 * A required key is forced into the stationary subsequence; this is used to
 * retain a row containing focus when the fallback insertBefore move is used.
 */
export function planKeyedList(
  previous: readonly KeyedListKey[],
  next: readonly KeyedListKey[],
  requiredKey?: KeyedListKey,
): KeyedListPlan {
  validateKeyedListKeys(previous);
  validateKeyedListKeys(next);

  const nextOrder = Object.freeze([...next]);
  const previousPositions = new Map<KeyedListKey, number>();
  const nextSet = new Set<KeyedListKey>();
  previous.forEach((key, index) => previousPositions.set(key, index));
  for (const key of nextOrder) nextSet.add(key);

  const matchedKeys = nextOrder.filter(key => previousPositions.has(key));
  const removedKeys = previous.filter(key => !nextSet.has(key));
  const previousSet = new Set(previous);
  const addedKeys = nextOrder.filter(key => !previousSet.has(key));

  const sequence = nextOrder.map((key, nextIndex) => ({
    nextIndex,
    previousIndex: previousPositions.get(key),
  })).filter((entry): entry is { nextIndex: number; previousIndex: number } => entry.previousIndex !== undefined);

  let stationaryIndices: number[];
  if (requiredKey === undefined) {
    stationaryIndices = lisIndices(sequence, 0, sequence.length);
  } else {
    const anchor = sequence.find(entry => Object.is(entry.previousIndex, previousPositions.get(requiredKey)) && entryKey(nextOrder, entry.nextIndex, requiredKey));
    if (!previousPositions.has(requiredKey) || !nextSet.has(requiredKey) || !anchor) {
      throw new RangeError("Required stationary keyed row must exist in both list orders.");
    }
    const anchorPosition = anchor.previousIndex;
    const leftEnd = sequence.findIndex(entry => entry.nextIndex === anchor.nextIndex);
    const left = sequence.slice(0, leftEnd).filter(entry => entry.previousIndex < anchorPosition);
    const right = sequence.slice(leftEnd + 1).filter(entry => entry.previousIndex > anchorPosition);
    stationaryIndices = [
      ...lisIndices(left, 0, left.length),
      anchor.nextIndex,
      ...lisIndices(right, 0, right.length),
    ];
  }

  return Object.freeze({
    nextOrder,
    matchedKeys: Object.freeze(matchedKeys),
    removedKeys: Object.freeze(removedKeys),
    addedKeys: Object.freeze(addedKeys),
    stationaryIndices: Object.freeze(stationaryIndices),
  });
}

function entryKey(order: readonly KeyedListKey[], index: number, key: KeyedListKey): boolean {
  return order[index] === key || (typeof key === "number" && Object.is(order[index], -0) && Object.is(key, 0));
}

/** Return the next-order indices of a longest increasing subsequence. */
function lisIndices(
  entries: readonly { nextIndex: number; previousIndex: number }[],
  start: number,
  end: number,
): number[] {
  const tails: number[] = [];
  const tailEntry: number[] = [];
  const predecessor = new Array<number>(end - start).fill(-1);
  for (let i = start; i < end; i++) {
    const value = entries[i]!.previousIndex;
    let low = 0;
    let high = tails.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (tails[mid]! < value) low = mid + 1;
      else high = mid;
    }
    tails[low] = value;
    predecessor[i - start] = low > 0 ? tailEntry[low - 1]! : -1;
    tailEntry[low] = i;
  }
  if (!tailEntry.length) return [];
  const result: number[] = [];
  let cursor = tailEntry[tails.length - 1]!;
  while (cursor >= 0) {
    result.push(entries[cursor]!.nextIndex);
    cursor = predecessor[cursor - start]!;
  }
  result.reverse();
  return result;
}
