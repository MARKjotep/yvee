import { Stateful, type IStateful } from "@/core/state/stateful.core";
import type { DOM } from "./node.dom";
import type { maybePromise } from "@/utils";

/** A stable key accepted by a keyed list. Map's SameValueZero equality applies. */
export type KeyedListKey = string | number;

export interface KeyedRow<T> {
  readonly item: Readonly<IStateful<T>>;
  readonly index: Readonly<IStateful<number>>;
}

export interface KeyedListOptions<T> {
  key(item: T): KeyedListKey;
  render(row: KeyedRow<T>): maybePromise<DOM>;
}

export type KeyedListSource<T> = Readonly<IStateful<readonly T[]>>;

declare const keyedListBrand: unique symbol;
/** Opaque child descriptor created by {@link keyed}. */
export interface KeyedList {
  readonly [keyedListBrand]: true;
}

const descriptors = new WeakSet<object>();

interface KeyedListDescriptor<T> extends KeyedList {
  readonly source: KeyedListSource<T>;
  readonly options: KeyedListOptions<T>;
}

/**
 * Describe a list whose row identity follows stable keys. Factories run once
 * per row lifetime; initial rendering waits for every asynchronous factory.
 */
export function keyed<T>(source: KeyedListSource<T>, options: KeyedListOptions<T>): KeyedList {
  if (!(source instanceof Stateful)) {
    throw new TypeError("keyed() source must be a Yvee Stateful instance (State or Derived).");
  }
  if (!options || typeof options.key !== "function" || typeof options.render !== "function") {
    throw new TypeError("keyed() requires key and render functions.");
  }
  const descriptor = Object.freeze({ source, options }) as unknown as KeyedListDescriptor<T>;
  descriptors.add(descriptor);
  return descriptor;
}

/** Internal renderer guard; structural lookalikes are intentionally rejected. */
export function isKeyedList(value: unknown): value is KeyedList {
  return typeof value === "object" && value !== null && descriptors.has(value);
}

/** Internal renderer access to the descriptor's typed inputs. */
export function getKeyedListDescriptor<T>(value: KeyedList): KeyedListDescriptor<T> {
  if (!isKeyedList(value)) throw new TypeError("Invalid Yvee keyed list descriptor.");
  return value as KeyedListDescriptor<T>;
}

/**
 * Encode a key as a deterministic, type-tagged, HTML-safe marker value.
 * Strings encode UTF-16 code units (including unpaired surrogates) as four
 * lowercase hexadecimal digits. Numbers use canonical finite Number spelling.
 */
export function encodeKeyedListKey(key: KeyedListKey): string {
  if (typeof key === "string") {
    let encoded = "s";
    for (let i = 0; i < key.length; i++) encoded += key.charCodeAt(i).toString(16).padStart(4, "0");
    return encoded;
  }
  if (typeof key !== "number" || !Number.isFinite(key)) {
    throw new TypeError("keyed() keys must be strings or finite numbers.");
  }
  return `n${String(Object.is(key, -0) ? 0 : key)}`;
}

export function validateKeyedListKeys(keys: readonly unknown[]): asserts keys is readonly KeyedListKey[] {
  const seen = new Set<KeyedListKey>();
  for (const key of keys) {
    encodeKeyedListKey(key as KeyedListKey);
    if (seen.has(key as KeyedListKey)) throw new TypeError(`Duplicate keyed() key: ${String(key)}.`);
    seen.add(key as KeyedListKey);
  }
}
