/** Error raised when a server render exceeds its configured output limit. */
export class ServerOutputLimitError extends Error {
  readonly maxOutputBytes!: number;

  constructor(maxOutputBytes: number) {
    super(`Server output exceeded the ${maxOutputBytes} byte limit`);
    this.name = 'ServerOutputLimitError';
    Object.defineProperty(this, 'maxOutputBytes', {
      configurable: false,
      enumerable: true,
      value: maxOutputBytes,
      writable: false,
    });
  }
}

/** A point to which a speculative output generation can be rolled back. */
export interface OutputBudgetCheckpoint {
  readonly reservedBytes: number;
  readonly pendingHighSurrogate: boolean;
}

/** Request-local exact UTF-8 accounting for serialized output spans. */
export class OutputBudget {
  private reserved = 0;
  private pendingHighSurrogate = false;

  constructor(readonly maxOutputBytes: number) {
    if (!Number.isSafeInteger(maxOutputBytes) || maxOutputBytes <= 0) {
      throw new RangeError('maxOutputBytes must be a positive safe integer');
    }
  }

  /** Reserve a known number of UTF-8 bytes before retaining its source span. */
  reserveBytes(bytes: number): void {
    if (this.pendingHighSurrogate) {
      throw new RangeError('use reserveSpan to resolve the pending surrogate in document order');
    }
    if (!Number.isSafeInteger(bytes) || bytes < 0) {
      throw new RangeError('reserved bytes must be a non-negative safe integer');
    }
    this.ensureFits(bytes);
    this.reserved += bytes;
  }

  /**
   * Measure and reserve a span before it is appended. A trailing high
   * surrogate is held pending until the next span determines whether it is
   * paired across the boundary. Only this one code unit can be uncharged.
   */
  reserveSpan(span: string): number {
    let added = 0;
    let pending = this.pendingHighSurrogate;
    let index = 0;

    if (pending) {
      if (span.length === 0) return 0;
      if (span.length > 0 && isLowSurrogate(span.charCodeAt(0))) {
        added += 4;
        index = 1;
      } else {
        added += 3;
      }
      pending = false;
    }

    for (; index < span.length; index++) {
      const unit = span.charCodeAt(index);
      if (isHighSurrogate(unit)) {
        if (index + 1 < span.length) {
          if (isLowSurrogate(span.charCodeAt(index + 1))) {
            added += 4;
            index++;
          } else {
            added += 3;
          }
        } else {
          pending = true;
        }
      } else if (isLowSurrogate(unit)) {
        added += 3;
      } else if (unit <= 0x7f) {
        added += 1;
      } else if (unit <= 0x7ff) {
        added += 2;
      } else {
        added += 3;
      }
    }

    this.ensureFits(added);
    this.reserved += added;
    this.pendingHighSurrogate = pending;
    return added;
  }

  /** Charge a trailing unpaired high surrogate before returning the document. */
  finish(): number {
    if (!this.pendingHighSurrogate) return 0;
    this.ensureFits(3);
    this.reserved += 3;
    this.pendingHighSurrogate = false;
    return 3;
  }

  /** End a text span when markup or another explicit boundary follows. */
  separate(): number {
    return this.finish();
  }

  checkpoint(): OutputBudgetCheckpoint {
    return { reservedBytes: this.reserved, pendingHighSurrogate: this.pendingHighSurrogate };
  }

  rollback(checkpoint: OutputBudgetCheckpoint): void {
    if (
      !Number.isSafeInteger(checkpoint.reservedBytes) ||
      checkpoint.reservedBytes < 0 ||
      checkpoint.reservedBytes > this.reserved
    ) {
      throw new RangeError('checkpoint is not an earlier output budget state');
    }
    this.reserved = checkpoint.reservedBytes;
    this.pendingHighSurrogate = checkpoint.pendingHighSurrogate;
  }

  private ensureFits(bytes: number): void {
    if (bytes > this.maxOutputBytes - this.reserved) {
      throw new ServerOutputLimitError(this.maxOutputBytes);
    }
  }
}

const isHighSurrogate = (unit: number) => unit >= 0xd800 && unit <= 0xdbff;
const isLowSurrogate = (unit: number) => unit >= 0xdc00 && unit <= 0xdfff;
