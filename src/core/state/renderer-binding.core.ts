import type { Elements } from "@/core/util/element.core";
import type { StateUpdate } from "./stateful.core";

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
}
