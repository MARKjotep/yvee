import type { Elements } from "@/core/util/element.core";
import type { RendererDeliveryGate, RendererStateBinding } from "@/core/state/renderer-binding.core";
import type { OZ } from "./oz.dom";

/** Identifies the plan entry that writes a target's children. `nodeKey` locates it at bind time. */
export interface RendererContentTarget<T = unknown> {
  readonly id: string;
  readonly render: (value: T) => Promise<{ html: string; oz: OZ }>;
}

/** Exact top-level nodes owned by one installation, including any bound root. */
export interface RendererBindingRoot {
  readonly nodes: readonly Node[];
}

/** One installation and its owned descendants. Object identity is the generation. */
export interface RendererBindingGeneration {
  readonly root: RendererBindingRoot;
  readonly ready: Promise<void>;
  /** Exact state registrations acquired by this generation after `ready`. */
  readonly preinstalled: readonly RendererStateBinding[];
  /** Exact acquired registrations for one source object. */
  registrationsFor?(source: object): readonly RendererStateBinding[];
  pause(): void;
  resume(): void;
  /** Disconnect attempt cancellation after ownership is transferred to the mount. */
  adopt?(): void;
  retire(): void;
}

/** Private mount hook for dynamic exact-node branches such as keyed rows. */
export interface ManagedRendererOwnerContext {
  readonly gate?: RendererDeliveryGate;
  registerBranch(target: Element, generation: RendererBindingGeneration): void;
  retireGeneration(target: Element, generation: RendererBindingGeneration): void;
  retireBranch(target: Element): void;
  trackKeyedOwner(target: Element, active: () => boolean): () => void;
  sweepDisconnectedKeyedOwners(): void;
}

/** One reversible body installation. The mount owns the corresponding head operation. */
export interface RouteBodyInstallation {
  readonly ready: Promise<void>;
  readonly preinstalled: readonly RendererStateBinding[];
  restore(): void;
  retireCandidate(): void;
  /** Prepare reversible ownership transfer; the returned operation seals it. */
  prepareFinalize(): () => void;
  finalize(): void;
  retirePrevious(): void;
}

/** A single-use snapshot of exact live target ownership and detached candidates. */
export interface RouteBodyPreparation {
  readonly targets: readonly Elements[];
  validate(): boolean;
  install(signal: AbortSignal): RouteBodyInstallation;
}

/** Owns the layout and all committed body branches for one mount lifetime. */
export interface ManagedRouteBodyOwner {
  readonly root: Element;
  /** Acquire the existing mount tree, including adopted SSR nodes, with delivery paused. */
  bindInitial(plan: OZ, signal: AbortSignal): RendererBindingGeneration;
  /** Prepare the affected branches within this mount and capture their current ownership. */
  prepare(state: object, value: unknown, signal: AbortSignal, gate?: RendererDeliveryGate): Promise<RouteBodyPreparation>;
  /** Revoke and drain the exact live bindings for this mount, once. */
  retire(): void;
}
