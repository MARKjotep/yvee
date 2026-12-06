import type { Elements } from "@/core/util/element.core";
import type { StateUpdate } from "./stateful.core";

/** Delivery boundary shared by the registrations of one route attempt. */
export class RendererDeliveryGate {
  private status: "closed" | "open" | "discarded" = "closed";
  private readonly pending = new Set<() => void>();

  get isOpen() { return this.status === "open"; }
  get isDiscarded() { return this.status === "discarded"; }
  defer(schedule: () => void) { if (this.status === "closed") this.pending.add(schedule); }
  /** Publication must be a flag write only. */
  open() { if (this.status === "closed") this.status = "open"; }
  discard() { if (this.status === "closed") { this.status = "discarded"; this.pending.clear(); } }
  /** Called after publication, outside the protected transaction. */
  drain() {
    if (!this.isOpen) return;
    const callbacks = [...this.pending];
    this.pending.clear();
    const errors: unknown[] = [];
    for (const callback of callbacks) {
      try { callback(); } catch (error) { errors.push(error); }
    }
    if (errors.length) throw new AggregateError(errors, "Renderer catch-up scheduling failed.");
  }
}

/** A subscription instance identified by the handle itself. */
export interface RendererStateBinding {
  pause(): void;
  resume(): void;
  retire(): void;
}

/** Internal registration inputs for a binding on a captured node. */
export interface RendererStateBindingOptions<T> {
  readonly element: Elements;
  readonly callback: (this: Elements, value: T, update: StateUpdate) => unknown;
  readonly phase: "update" | "loaded";
  readonly paused?: boolean;
  readonly gate?: RendererDeliveryGate;
}
