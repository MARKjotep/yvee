import { inlineContent } from "./trust.dom";
import { bindRendererGeneration, Wizard, type OZ } from "./oz.dom";
import { Stateful, type IStateful, type StateUpdate } from "@/core/state/stateful.core";
import { dom, DOM } from "./node.dom";
import { CATT } from "./cat.dom";
import { ATTR } from "../attr/attr.dom";
import { isArray, isFunction, isObject, ngify, type maybePromise } from "@/utils";
import { Idm } from "./idm.dom";
import { resolveElementInRoot, type Elements } from "@/core/util/element.core";
import type { DOMContext } from "./contracts.dom";
import { escapeHTML } from "./escape.dom";
import { batch } from "@/core/state/batch.core";
import {
  encodeKeyedListKey,
  getKeyedListDescriptor,
  isKeyedList,
  validateKeyedListKeys,
  type KeyedListKey,
} from "./keyed.dom";
import { planKeyedList } from "./keyed-plan.dom";
import type { OutputBudget } from "./output-budget.dom";
import { writeEscapedHTML } from "./escape.dom";
import type { ManagedRendererOwnerContext, ManagedRouteBodyOwner, RouteBodyInstallation, RouteBodyPreparation, RendererBindingGeneration, RendererContentTarget } from "./route-ownership.dom";

export interface RenderedDOM {
  ctx: string;
  oz: OZ;
  id: string | undefined;
}

/** Private hook for a mounted route root's synchronous DOM replacement boundary. */
export interface RouteBodyBinding {
  element: Elements;
  value: DOMContext;
  html: string;
  update?: StateUpdate;
  install(): void;
  bind(): Promise<void>;
}
type RouteBodyCommit = (binding: RouteBodyBinding) => Promise<void> | void;
const routeBodyCommits = new WeakMap<object, RouteBodyCommit>();

export interface PreparedRouteTarget {
  readonly element: Elements;
  readonly html: string;
  readonly oz: CATT["OZ"];
  /** Confirms that this target still refers to the registration and node prepared. */
  validate(): boolean;
  /** Installs candidate markup and returns an exact-node rollback operation. */
  install(): void;
  restore(): void;
  bind(isCurrent?: () => boolean): Promise<void>;
}

/** Private transaction boundary shared by route body coordinators. */
export interface PreparedRouteTargetSet {
  readonly targets: readonly PreparedRouteTarget[];
  validate(): boolean;
  install(): void;
  restore(): void;
  /** Drop parked target references after a managed transaction settles. */
  release?(): void;
}

/** Restoration failed after a managed body write; the owning mount must poison its slot. */
export class RouteBodyPoisonError extends AggregateError {
  readonly poison = true;
  constructor(errors: readonly unknown[], message = "Managed route body restoration failed.") {
    super(errors, message);
    this.name = "RouteBodyPoisonError";
  }
}

/** A target replacement would detach another live managed mount root. */
export class NestedManagedMountError extends Error {
  constructor() {
    super("A managed route target cannot remove a live nested mount root.");
    this.name = "NestedManagedMountError";
  }
}

const managedMountRoots = new Set<Element>();
/** Private mount ownership hook used by the route coordinator. */
export function registerManagedMountRoot(root: Element) {
  managedMountRoots.add(root);
  return () => managedMountRoots.delete(root);
}

const installedBodyGenerations = new WeakMap<Element, RendererBindingGeneration>();
interface ManagedRouteOwnershipIndex {
  readonly branches: Map<Element, RendererBindingGeneration>;
  readonly live: Set<RendererBindingGeneration>;
  ownerContext?: ManagedRendererOwnerContext;
}

/** Create the private lifetime owner for one mounted route host. */
export function createManagedRouteBodyOwner(root: Element): ManagedRouteBodyOwner {
  let retired = false;
  let initial: RendererBindingGeneration | undefined;
  const live = new Set<RendererBindingGeneration>();
  const branches = new Map<Element, RendererBindingGeneration>();
  const keyedOwners = new Set<{ target: Element; active: () => boolean }>();
  const ownership: ManagedRouteOwnershipIndex = { branches, live };
  const ownerContext: ManagedRendererOwnerContext = {
    trackKeyedOwner(target, active) {
      const registration = { target, active };
      keyedOwners.add(registration);
      return () => { keyedOwners.delete(registration); };
    },
    sweepDisconnectedKeyedOwners() {
      const errors: unknown[] = [];
      for (const registration of [...keyedOwners]) {
        const { target, active } = registration;
        if (target.isConnected || !keyedOwners.has(registration) || !active()) continue;
        try { ownerContext.retireBranch(target); } catch (error) { errors.push(error); }
      }
      if (errors.length === 1) throw errors[0];
      if (errors.length) throw new AggregateError(errors, "Disconnected keyed owner cleanup failed.");
    },
    registerBranch(target, generation) {
      branches.set(target, generation);
      installedBodyGenerations.set(target, generation);
      live.add(generation);
    },
    retireGeneration(target, generation) {
      if (branches.get(target) === generation) branches.delete(target);
      if (installedBodyGenerations.get(target) === generation) installedBodyGenerations.delete(target);
      live.delete(generation);
      generation.retire();
    },
    retireBranch(target) {
      const entries = [...branches].filter(([node]) => node === target || target.contains(node));
      const errors: unknown[] = [];
      for (const [node, generation] of entries.reverse()) {
        branches.delete(node);
        if (installedBodyGenerations.get(node) === generation) installedBodyGenerations.delete(node);
        live.delete(generation);
        try { generation.retire(); } catch (error) { errors.push(error); }
      }
      if (errors.length) throw new AggregateError(errors, "Managed keyed branch cleanup failed.");
    },
  };
  ownership.ownerContext = ownerContext;
  const assertLive = () => { if (retired) throw new Error("Managed route body owner has been retired."); };
  return {
    root,
    bindInitial(plan, signal) {
      assertLive();
      if (initial) throw new Error("Managed route body owner is already bound.");
      const partitions = plan.partitionByContentTarget(root);
      const acquired = partitions.map(partition => ({
        target: partition.target,
        generation: bindRendererGeneration(partition.plan, root, signal, false, ownerContext),
      }));
      for (const partition of acquired) {
        live.add(partition.generation);
        if (partition.target) {
          branches.set(partition.target, partition.generation);
          installedBodyGenerations.set(partition.target, partition.generation);
        }
      }
      let retiredGeneration = false;
      initial = {
        root: { nodes: [root] },
        get preinstalled() { return acquired.flatMap(partition => partition.generation.preinstalled); },
        registrationsFor(source) { return acquired.flatMap(partition => partition.generation.registrationsFor?.(source) ?? []); },
        ready: Promise.all(acquired.map(partition => partition.generation.ready)).then(() => undefined),
        pause() { for (const partition of acquired) partition.generation.pause(); },
        resume() { for (const partition of acquired) partition.generation.resume(); },
        adopt() { for (const partition of acquired) partition.generation.adopt?.(); },
        retire() {
          if (retiredGeneration) return;
          retiredGeneration = true;
          const errors: unknown[] = [];
          for (const partition of [...acquired].reverse()) {
            try { partition.generation.retire(); } catch (error) { errors.push(error); }
            if (partition.target && installedBodyGenerations.get(partition.target) === partition.generation) installedBodyGenerations.delete(partition.target);
          }
          if (errors.length) throw new AggregateError(errors, "Initial managed renderer cleanup failed.");
        },
      };
      return initial;
    },
    async prepare(state, value, signal, gate) {
      assertLive();
      const attemptOwnership = gate ? { ...ownership, ownerContext: { ...ownerContext, gate } } : ownership;
      const prepared = await prepareManagedRouteBody(state, value, root, attemptOwnership);
      const targets = prepared.targets;
      if (retired || signal.aborted) throw new Error("Managed route body preparation was cancelled.");
      const inner = prepared.install;
      return {
        ...prepared,
        install: (attemptSignal: AbortSignal) => {
          assertLive();
          const installation = inner.call(prepared, attemptSignal);
          const previous = targets.flatMap(target => [...branches]
            .filter(([node]) => node === target || (target as Element).contains(node))
            .map(([, generation]) => generation));
          let transferred: RendererBindingGeneration[] = [];
          return {
            get ready() { return installation.ready; },
            get preinstalled() { return installation.preinstalled; },
            restore() { installation.restore(); },
            retireCandidate() {
              try { installation.retireCandidate(); }
              finally { for (const generation of transferred) live.delete(generation); }
            },
            prepareFinalize() {
              const seal = installation.prepareFinalize();
              transferred = targets.flatMap(target => [...branches]
                .filter(([node]) => node === target || (target as Element).contains(node))
                .map(([, generation]) => generation));
              for (const generation of transferred) { generation.adopt?.(); live.add(generation); }
              return seal;
            },
            finalize() { this.prepareFinalize()(); },
            retirePrevious() {
              try { installation.retirePrevious(); }
              finally { for (const generation of previous) live.delete(generation); }
            },
          };
        },
      };
    },
    retire() {
      if (retired) return;
      retired = true;
      const errors: unknown[] = [];
      for (const generation of [...live].reverse()) {
        try { generation.retire(); } catch (error) { errors.push(error); }
      }
      for (const [target, generation] of branches) {
        if (installedBodyGenerations.get(target) === generation) installedBodyGenerations.delete(target);
      }
      branches.clear();
      keyedOwners.clear();
      live.clear();
      initial = undefined;
      if (errors.length) throw new AggregateError(errors, "Managed route body owner cleanup failed.");
    },
  };
}

/** Associate an already-bound initial mount generation with its route targets. */
export function registerManagedRouteGeneration(
  state: object,
  root: ParentNode & { readonly nodeType: number },
  generation: RendererBindingGeneration,
) {
  const owned: Element[] = [];
  for (const descriptor of routeTargetDescriptors.get(state)?.values() ?? []) {
    const element = resolveElementInRoot(root, descriptor.id, { required: false });
    if (!element) continue;
    installedBodyGenerations.set(element, generation);
    owned.push(element);
  }
  return () => {
    for (const element of owned) if (installedBodyGenerations.get(element) === generation) installedBodyGenerations.delete(element);
  };
}

type RouteTargetDescriptor = RendererContentTarget;
const routeTargetDescriptors = new WeakMap<object, Map<string, RouteTargetDescriptor>>();
const routeTargetGenerations = new WeakMap<object, number>();
// Consecutive generations can acquire the same descriptor before the outgoing
// generation retires. Keep it registered until the last acquisition is released.
const routeTargetAcquisitions = new WeakMap<RouteTargetDescriptor, number>();

function advanceRouteTargetGeneration(state: object) {
  routeTargetGenerations.set(state, (routeTargetGenerations.get(state) ?? 0) + 1);
}

function registerRouteTarget(state: object, descriptor: RouteTargetDescriptor) {
  routeTargetAcquisitions.set(descriptor, (routeTargetAcquisitions.get(descriptor) ?? 0) + 1);
  let targets = routeTargetDescriptors.get(state);
  if (!targets) routeTargetDescriptors.set(state, targets = new Map());
  if (targets.get(descriptor.id) !== descriptor) advanceRouteTargetGeneration(state);
  targets.set(descriptor.id, descriptor);
}

function unregisterRouteTarget(state: object, descriptor: RouteTargetDescriptor) {
  const acquisitions = routeTargetAcquisitions.get(descriptor) ?? 0;
  if (acquisitions > 1) {
    routeTargetAcquisitions.set(descriptor, acquisitions - 1);
    return;
  }
  if (!acquisitions) return;
  routeTargetAcquisitions.delete(descriptor);
  const targets = routeTargetDescriptors.get(state);
  if (targets?.get(descriptor.id) !== descriptor) return;
  targets.delete(descriptor.id);
  advanceRouteTargetGeneration(state);
  if (!targets.size) routeTargetDescriptors.delete(state);
}

/** Prepare every live DOM target bound to this state without touching live DOM. */
export async function prepareRouteTargets(
  state: object,
  value: unknown,
  root: ParentNode & { readonly nodeType: number } = document,
): Promise<PreparedRouteTarget[]> {
  const generation = routeTargetGenerations.get(state) ?? 0;
  const descriptors = [...(routeTargetDescriptors.get(state)?.values() ?? [])];
  const candidates = descriptors
    .map(descriptor => ({ descriptor, element: resolveElementInRoot(root, descriptor.id, { required: false }) }))
    .filter((candidate): candidate is { descriptor: RouteTargetDescriptor; element: Elements } =>
      !!candidate.element && candidate.element.isConnected,
    );
  // A parent target's replacement owns its whole descendant subtree. Do not
  // prepare a nested target against the outgoing element that the parent will
  // detach; the parent's rendered OZ snapshot owns any descendant bindings it
  // recreates.
  const outermost = candidates.filter(candidate =>
    !candidates.some(parent => parent !== candidate && parent.element.contains(candidate.element)),
  );
  const prepared: PreparedRouteTarget[] = [];
  for (const { descriptor, element } of outermost) {
    const result = await descriptor.render(value);
    const registrations = routeTargetDescriptors.get(state);
    const isCurrentRegistration = () => registrations?.get(descriptor.id) === descriptor;
    let original: DocumentFragment | undefined;
    let installed = false;
    prepared.push({
      element,
      html: result.html,
      oz: result.oz,
      validate() {
        return (routeTargetGenerations.get(state) ?? 0) === generation && isCurrentRegistration() && element.isConnected && resolveElementInRoot(root, descriptor.id, { required: false }) === element;
      },
      install() {
        if (!this.validate()) throw new Error(`Prepared route target '${descriptor.id}' is stale.`);
        if (installed) throw new Error(`Prepared route target '${descriptor.id}' is already installed.`);
        if (element.innerHTML === result.html) { installed = true; return; }
        original = element.ownerDocument.createDocumentFragment();
        while (element.firstChild) original.append(element.firstChild);
        installed = true;
        element.innerHTML = result.html;
      },
      bind(isCurrent = () => true) { return Wizard.RPS(result.oz, isCurrent).then(() => undefined); },
      restore() {
        if (!installed) return;
        if (!original) { installed = false; return; }
        while (element.firstChild) element.removeChild(element.firstChild);
        element.append(original);
        original = undefined;
        installed = false;
      },
    });
  }
  return prepared;
}

/** Prepare and journal a complete target set so callers can validate before any write. */
export async function prepareRouteTargetSet(
  state: object,
  value: unknown,
  root: ParentNode & { readonly nodeType: number } = document,
): Promise<PreparedRouteTargetSet> {
  const generation = routeTargetGenerations.get(state) ?? 0;
  const targets = await prepareRouteTargets(state, value, root);
  let activeTargets = targets;
  let installed = false;
  const validate = () => (routeTargetGenerations.get(state) ?? 0) === generation && activeTargets.every(target => target.validate());
  return {
    get targets() { return activeTargets; },
    validate,
    install() {
      if (!validate()) throw new Error("Prepared route target set is stale.");
      if (installed) throw new Error("Prepared route target set is already installed.");
      try {
        for (const target of activeTargets) target.install();
        installed = true;
      } catch (error) {
        const rollbackErrors: unknown[] = [];
        for (const target of [...activeTargets].reverse()) {
          try { target.restore(); } catch (rollbackError) { rollbackErrors.push(rollbackError); }
        }
        if (rollbackErrors.length) throw new AggregateError([error, ...rollbackErrors], "Prepared route target install and rollback failed.");
        throw error;
      }
    },
    restore() {
      const errors: unknown[] = [];
      for (const target of [...activeTargets].reverse()) {
        try { target.restore(); } catch (error) { errors.push(error); }
      }
      installed = false;
      if (errors.length === 1) throw errors[0];
      if (errors.length) throw new AggregateError(errors, "Prepared route target restoration failed.");
    },
    release() { activeTargets = []; },
  };
}

/** Prepare one reversible body transaction against a mount's captured root. */
export async function prepareManagedRouteBody(
  state: object,
  value: unknown,
  root: ParentNode & { readonly nodeType: number },
  ownership?: ManagedRouteOwnershipIndex,
): Promise<RouteBodyPreparation> {
  const targetSet = await prepareRouteTargetSet(state, value, root);
  let targets = [...targetSet.targets];
  const targetElements = targets.map(target => target.element);
  const releasePreparation = () => { targetSet.release?.(); targetElements.length = 0; targets = []; };
  let consumed = false;
  const hasNestedMount = () => targets.some(target =>
    [...managedMountRoots].some(mount => mount !== target.element && target.element.contains(mount) && mount.isConnected),
  );
  const validate = () => !consumed && targetSet.validate() && !hasNestedMount();
  const preparation: RouteBodyPreparation = {
    targets: targetElements,
    validate,
    install(signal) {
      if (hasNestedMount()) throw new NestedManagedMountError();
      if (!validate()) throw new Error("Prepared managed route body is stale.");
      if (consumed) throw new Error("Prepared managed route body is single use.");
      consumed = true;
      const journals: {
        target: PreparedRouteTarget;
        parked: DocumentFragment;
        previous: { target: Element; generation: RendererBindingGeneration }[];
        candidate: { target: Element; generation: RendererBindingGeneration }[];
        changed: boolean;
        parkedAll: boolean;
      }[] = [];
      const branches = ownership?.branches;
      const lookupBranches = (target: Element) => branches
        ? [...branches].filter(([node]) => node === target || target.contains(node)).map(([node, generation]) => ({ target: node, generation }))
        : (installedBodyGenerations.get(target) ? [{ target, generation: installedBodyGenerations.get(target)! }] : []);
      const writeBranch = (target: Element, generation?: RendererBindingGeneration) => {
        if (generation) {
          branches?.set(target, generation);
          installedBodyGenerations.set(target, generation);
        } else {
          branches?.delete(target);
          installedBodyGenerations.delete(target);
        }
      };
      const throwRestoreFailure = (errors: unknown[], primary?: unknown): never => {
        const all = primary === undefined ? errors : [primary, ...errors];
        throw new RouteBodyPoisonError(all, "Managed route body installation could not be restored exactly.");
      };
      try {
        // Capture all outgoing owners before pausing any of them, including
        // targets that a later write failure may prevent us from reaching.
        for (const target of targets) journals.push({
          target,
          parked: target.element.ownerDocument.createDocumentFragment(),
          previous: lookupBranches(target.element),
          candidate: [],
          changed: false,
          parkedAll: false,
        });
        // Pause every outgoing branch before the first DOM move. No user callback
        // can interleave these synchronous writes.
        for (const generation of new Set(journals.flatMap(journal => journal.previous.map(entry => entry.generation)))) generation.pause();
        for (const journal of journals) {
          const target = journal.target;
          const element = target.element;
          journal.changed = true;
          while (element.firstChild) journal.parked.append(element.firstChild);
          journal.parkedAll = true;
          element.innerHTML = target.html;
          // Setup is queued by the generation; all target markup is installed
          // before any connected ready/element hook can run.
          const partitions = target.oz.partitionByContentTarget(element, element);
          for (const partition of partitions) {
            const generation = bindRendererGeneration(partition.plan, element, signal, false, ownership?.ownerContext);
            const branch = partition.target ?? element;
            journal.candidate.push({ target: branch, generation });
            ownership?.live.add(generation);
          }
        }
      } catch (primary) {
        const errors: unknown[] = [];
        for (const journal of [...journals].reverse()) {
          try {
            for (const candidate of journal.candidate) candidate.generation.pause();
            if (journal.changed) {
              if (!journal.parkedAll) {
                while (journal.target.element.firstChild) journal.parked.append(journal.target.element.firstChild);
              } else {
                while (journal.target.element.firstChild) journal.target.element.removeChild(journal.target.element.firstChild);
              }
              journal.target.element.append(journal.parked);
            }
            for (const candidate of journal.candidate) {
              try { candidate.generation.retire(); } finally { ownership?.live.delete(candidate.generation); }
            }
          } catch (error) { errors.push(error); }
          if (journal.changed) {
            for (const [node, generation] of branches ?? []) {
              if (journal.target.element === node || journal.target.element.contains(node)) writeBranch(node);
            }
            for (const previous of journal.previous) writeBranch(previous.target, previous.generation);
          }
          while (journal.parked.firstChild) journal.parked.removeChild(journal.parked.firstChild);
        }
        for (const generation of new Set(journals.flatMap(journal => journal.previous.map(entry => entry.generation)))) {
          try { generation.resume(); } catch (error) { errors.push(error); }
        }
        releasePreparation();
        if (errors.length) throwRestoreFailure(errors, primary);
        throw primary;
      }

      let phase: "installed" | "restored" | "finalized" = "installed";
      let finalizePrepared = false;
      let previousRetired = false;
      let candidateRetired = false;
      const ready = Promise.all(journals.flatMap(journal => journal.candidate.map(candidate => candidate.generation.ready))).then(() => undefined);
      const retireCandidate = () => {
        if (candidateRetired) return;
        if (phase === "installed") throw new Error("Restore the managed route body before retiring its candidate.");
        candidateRetired = true;
        const errors: unknown[] = [];
        for (const journal of [...journals].reverse()) {
          for (const candidate of [...journal.candidate].reverse()) {
            try { candidate.generation.retire(); } catch (error) { errors.push(error); }
            ownership?.live.delete(candidate.generation);
          }
          journal.candidate = [];
        }
        journals.length = 0;
        releasePreparation();
        if (errors.length) throw new AggregateError(errors, "Managed route candidate cleanup failed.");
      };
      const retirePrevious = () => {
        if (previousRetired) return;
        if (phase !== "finalized") throw new Error("Finalize the managed route body before retiring its previous generation.");
        previousRetired = true;
        const errors: unknown[] = [];
        const previous = new Set(journals.flatMap(journal => journal.previous.map(entry => entry.generation)));
        for (const journal of journals) {
          while (journal.parked.firstChild) journal.parked.removeChild(journal.parked.firstChild);
        }
        for (const generation of previous) {
          try { generation.retire(); } catch (error) { errors.push(error); }
          ownership?.live.delete(generation);
        }
        journals.length = 0;
        releasePreparation();
        if (errors.length) throw new AggregateError(errors, "Previous managed route generation cleanup failed.");
      };
      const installation: RouteBodyInstallation = {
        ready,
        get preinstalled() {
          return journals.flatMap(journal => journal.candidate.flatMap(candidate => candidate.generation.registrationsFor?.(state) ?? []));
        },
        restore() {
          if (phase === "restored") return;
          if (phase === "finalized") throw new Error("A finalized managed route body cannot be restored.");
          const errors: unknown[] = [];
          for (const journal of [...journals].reverse()) {
            for (const candidate of journal.candidate) try { candidate.generation.pause(); } catch (error) { errors.push(error); }
            try {
              while (journal.target.element.firstChild) journal.target.element.removeChild(journal.target.element.firstChild);
              journal.target.element.append(journal.parked);
              for (const [node] of branches ?? []) {
                if (journal.target.element === node || journal.target.element.contains(node)) writeBranch(node);
              }
              for (const previous of journal.previous) writeBranch(previous.target, previous.generation);
            } catch (error) { errors.push(error); }
          }
          for (const generation of new Set(journals.flatMap(journal => journal.previous.map(entry => entry.generation)))) {
            try { generation.resume(); } catch (error) { errors.push(error); }
          }
          phase = "restored";
          if (errors.length) throw new RouteBodyPoisonError(errors);
        },
        retireCandidate,
        prepareFinalize() {
          if (finalizePrepared) throw new Error("Managed route finalization is single use.");
          if (phase !== "installed") throw new Error("Only an installed managed route body can be finalized.");
          if (signal.aborted) throw new Error("Cannot finalize a cancelled managed route body.");
          finalizePrepared = true;
          for (const journal of journals) {
            for (const [node] of branches ?? []) {
              if (journal.target.element === node || journal.target.element.contains(node)) writeBranch(node);
            }
            for (const previous of journal.previous) writeBranch(previous.target);
            for (const candidate of journal.candidate) {
              writeBranch(candidate.target, candidate.generation);
              candidate.generation.adopt?.();
              candidate.generation.resume();
            }
          }
          return () => {
            if (phase !== "installed") throw new Error("Managed route finalization is no longer available.");
            phase = "finalized";
          };
        },
        finalize() {
          installation.prepareFinalize()();
        },
        retirePrevious,
      };
      return installation;
    },
  };
  return preparation;
}

export function setRouteBodyCommit(state: object, commit?: RouteBodyCommit) {
  if (commit) routeBodyCommits.set(state, commit);
  else routeBodyCommits.delete(state);
  return () => { if (routeBodyCommits.get(state) === commit) routeBodyCommits.delete(state); };
}

// Recursion is local to this module. A global renderer registration keeps the
// entire DOM implementation reachable even for consumers that only use State.
/** Internal SSR variant; the public low-level renderDom contract stays unchanged. */
export async function renderDomWithBudget(
  node: maybePromise<DOM>,
  pid: Idm | string = new Idm(),
  budget?: OutputBudget,
  signal?: AbortSignal,
  proposedValues?: ReadonlyMap<object, unknown>,
): Promise<RenderedDOM> {
  const { tag, attr, ctx } = await Promise.resolve(node);

  const idm = pid instanceof Idm ? pid : Idm.fromId(pid);
  const id = idm.nextId;
  const catt = new CATT(id, idm);
  if (proposedValues) catt.proposedValues = proposedValues;
  const nonceAttr = ["script", "style"].includes(tag.toLowerCase()) && idm.nonce !== undefined ? { ...attr, nonce: idm.nonce } : attr;
  const attributes = new ATTR(nonceAttr);
  catt.ownerTag = tag;

  if (budget) attributes.getBounded(catt);
  else attributes.get(catt);
  const scopedRow = idm.takeScopedRow();
  if (scopedRow) catt.setScopedRow(scopedRow);
  const context = CTX.withBudget(tag, ctx, budget, signal);
  const html = await context.get(catt);

  return {
    ctx: html,
    oz: catt.OZ.set(catt),
    id: catt.id,
  };
}

const TAGS = [
  "area",
  "base",
  "br",
  "col",
  "command",
  "embed",
  "hr",
  "img",
  "input",
  "keygen",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
];
const hasTag = (tag: string) => TAGS.includes(tag.toLowerCase());

const appendEscaped = (value: unknown, budget?: OutputBudget) => {
  const spans: string[] = [];
  writeEscapedHTML(value, span => {
    budget?.reserveSpan(span);
    spans.push(span);
  });
  return spans.join("");
};

const ctx_value = async (value: unknown, catt: CATT, budget?: OutputBudget, signal?: AbortSignal): Promise<string> => {
  signal?.throwIfAborted();
  const cc = await Promise.resolve(value);
  signal?.throwIfAborted();

  if (isArray(cc)) {
    const results: string[] = [];
    for (const c of cc) {
      signal?.throwIfAborted();
      results.push(await ctx_value(c, catt, budget, signal));
    }
    return results.join("");
  } else if (isKeyedList(cc)) {
    throw new TypeError("keyed() must be a direct child of an explicit list element.");
  } else if (cc instanceof DOM) {
    const { ctx, oz } = await renderDomWithBudget(cc, catt.IDM, budget, signal, catt.proposedValues);

    catt.OZ.push(oz);
    return ctx;
  } else if (isObject(cc)) {
    if (cc instanceof Set) {
      return appendEscaped([...cc].join(" "), budget);
    }
    return appendEscaped(ngify(cc), budget);
  } else if (isFunction(cc)) {
    signal?.throwIfAborted();
    return await ctx_value((cc as any)(), catt, budget, signal);
  } else if (cc !== undefined && cc !== null) {
    return appendEscaped(cc, budget);
  }
  return "";
};

async function processCTXStatefulWithBudget(value: unknown, xid?: string, nonce?: string, budget?: OutputBudget, signal?: AbortSignal, proposedValues?: ReadonlyMap<object, unknown>) {
  const ndm = xid ? Idm.fromId(xid, nonce) : new Idm(undefined, 0, nonce);
  const catt = new CATT(ndm.id, ndm);
  if (proposedValues) catt.proposedValues = proposedValues;
  const ctx = await ctx_value(value, catt, budget, signal);
  return { ctx, catt };
};

export const processCTXStateful = (value: unknown, xid?: string, nonce?: string, proposedValues?: ReadonlyMap<object, unknown>) =>
  processCTXStatefulWithBudget(value, xid, nonce, undefined, undefined, proposedValues);

async function Callback(this: Elements, arg: DOMContext, nonce?: string, update?: StateUpdate, scopedId?: string, routeRoot?: object) {
  const elementId = scopedId ?? this.id;
  if (elementId) {
    const { ctx, catt } = await processCTXStateful(arg, elementId, nonce);
    if (update && !update.isCurrent()) return false;
    const install = () => { if (this.innerHTML !== ctx) this.innerHTML = ctx; };
    const bind = async () => { await Wizard.RPS(catt.OZ, update?.isCurrent); };
    const routeCommit = routeRoot && routeBodyCommits.get(routeRoot);
    if (routeCommit) {
      await routeCommit({ element: this, value: arg, html: ctx, ...(update ? { update } : {}), install, bind });
      return true;
    }
    if (this.innerHTML !== ctx) {
      install();
      await bind();
      return true;
    }
  }

  return false;
}

async function processCTXWithBudget(
  v: DOMContext,
  len: number,
  catt: CATT,
  inner: string[] = [],
  budget?: OutputBudget,
  signal?: AbortSignal,
) {
  signal?.throwIfAborted();
  if (isArray<DOMContext>(v)) {
    const direct = flattenDirectChildren(v);
    const keyedChildren = direct.filter(isKeyedList);
    if (keyedChildren.length) {
      if (keyedChildren.length !== 1 || direct.length !== 1) {
        throw new TypeError("A keyed list must be the only direct child of its list element.");
      }
      inner.push(await renderKeyedList(keyedChildren[0]!, catt, budget, signal));
      return;
    }
    for (const vv of v) {
      signal?.throwIfAborted();
      await processCTXWithBudget(vv, v.length, catt, inner, budget, signal);
    }
  } else if (isKeyedList(v)) {
    inner.push(await renderKeyedList(v, catt, budget, signal));
  } else if (v instanceof Stateful) {
    if (len > 1) {
      await processCTXWithBudget(
        await dom("div", {}, v),
        len,
        catt,
        inner,
        budget,
        signal,
      );
    } else {
      const VL = catt.stateValue(v);
      const entry = VL instanceof DOM ? "dom" : "ctx";
      // Scoped targets use an internal marker and need not have an HTML id.
      const scopedId = catt.scoped ? catt.xid : undefined;
      const targetId = scopedId ?? catt.id ?? catt.xid;
      const callback = function (this: Elements, arg: DOMContext, update: StateUpdate) { return Callback.call(this, arg, catt.IDM.nonce, update, scopedId, v); };
      const legacySetup = v.call(callback, entry);
      let descriptor!: RouteTargetDescriptor;
      const setup = async (id: string) => {
        registerRouteTarget(v, descriptor);
        try {
          const stop = await legacySetup(id);
          return () => { unregisterRouteTarget(v, descriptor); stop(); };
        } catch (error) {
          unregisterRouteTarget(v, descriptor);
          throw error;
        }
      };
      // Managed generations acquire this exact descriptor without installing
      // the legacy ID-based Stateful subscription. Standalone staging keeps
      // using `setup` unchanged.
      Object.assign(setup, {
        acquireDescriptor: () => {
          registerRouteTarget(v, descriptor);
          return () => unregisterRouteTarget(v, descriptor);
        },
      });
      descriptor = {
        id: targetId,
        render: async proposed => {
          const rendered = await processCTXStatefulWithBudget(proposed, `${targetId}-0`, catt.IDM.nonce, budget, signal, new Map([...catt.proposedValues, [v, proposed]]));
          // Carry the route source binding into the new generation so its
          // exact registration can be preinstalled before the state handoff.
          rendered.catt.addBinding({ source: v, callback, phase: "update", nodeKey: targetId, setup, setupIdentity: {}, contentTarget: descriptor });
          rendered.catt.OZ.set(rendered.catt);
          return { html: rendered.ctx, oz: rendered.catt.OZ };
        },
      };
      const { ctx, catt: _ct } = await processCTXStatefulWithBudget(VL, catt.xid + "-0", catt.IDM.nonce, budget, signal, catt.proposedValues);
      catt.xid = _ct.xid;

      inner.push(ctx);
      catt.OZ.push(_ct.OZ);
      catt.states.push(setup);
      catt.addBinding({ source: v, callback, phase: "update", nodeKey: targetId, setup, setupIdentity: {}, contentTarget: descriptor });
    }
  } else {
    inner.push(await ctx_value(v, catt, budget, signal));
  }
}

export const processCTX = (v: DOMContext, len: number, catt: CATT, inner: string[] = []) =>
  processCTXWithBudget(v, len, catt, inner);

function flattenDirectChildren(values: readonly DOMContext[]): DOMContext[] {
  const flat: DOMContext[] = [];
  for (const value of values) {
    if (isArray<DOMContext>(value)) flat.push(...flattenDirectChildren(value));
    else flat.push(value);
  }
  return flat;
}

interface KeyedRowInstance {
  key: KeyedListKey;
  readonly slot: string;
  readonly item: Stateful<unknown>;
  readonly index: Stateful<number>;
  readonly html: string;
  readonly oz: import("./oz.dom").OZ;
  activated: boolean;
  setup?: Promise<void>;
  element: Element | undefined;
  managedGenerations: RendererBindingGeneration[] | undefined;
}

const VOID_TAGS = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);
const RAW_TEXT_TAGS = new Set(["script", "style", "textarea", "title"]);

async function renderKeyedList(value: unknown, catt: CATT, budget?: OutputBudget, signal?: AbortSignal): Promise<string> {
  signal?.throwIfAborted();
  const { source, options } = getKeyedListDescriptor<unknown>(value as import("./keyed.dom").KeyedList);
  const sourceState = source as Stateful<readonly unknown[]>;
  const listTag = (catt as CATT & { ownerTag?: string }).ownerTag?.toLowerCase() ?? "";
  if (!listTag || VOID_TAGS.has(listTag) || RAW_TEXT_TAGS.has(listTag) || listTag === "head") {
    throw new TypeError("A keyed list requires a non-void, non-head, non-raw-text list element.");
  }
  if (hasAttributeName(catt.map.keys(), "data-yv-keyed")) throw new TypeError("The data-yv-keyed attribute is reserved by Yvee.");

  const listId = catt.IDM.nextId;
  let rows: KeyedRowInstance[];
  while (true) {
    const checkpoint = budget?.checkpoint();
    // Proposed transaction values stay fixed; live source values must be read
    // again after an async factory changes them while the initial rows render.
    const sourceValue = catt.stateValue(sourceState);
    if (!Array.isArray(sourceValue)) throw new TypeError("keyed() source value must be an array.");
    const snapshot = [...sourceValue];
    rows = await prepareInitialRows(snapshot, options, listId, budget, signal, catt.proposedValues);
    signal?.throwIfAborted();
    if (catt.proposedValues.has(sourceState)) break;
    const latest = sourceState.value;
    if (!Array.isArray(latest)) throw new TypeError("keyed() source value must be an array.");
    if (latest.length === snapshot.length && latest.every((item, index) => Object.is(item, snapshot[index]))) break;
    if (checkpoint) budget!.rollback(checkpoint);
    // These rows have not been staged, so dropping their private State objects
    // releases the abandoned generation without touching live browser owners.
  }
  catt.attr_push("data-yv-keyed", escapeHTML(listId));
  for (const row of rows) catt.OZ.push(row.oz);

  let owner: Elements | undefined;
  let managedOwnerContext: ManagedRendererOwnerContext | undefined;
  let current = rows;
  let nextSlot = rows.length;
  let generation = 0;
  let committing = false;
  let drainingQueue = false;
  const queued: { run: () => Promise<void>; resolve: () => void; reject: (error: unknown) => void }[] = [];
  const disposed = { value: false };

  const releaseRow = (row: KeyedRowInstance, element = row.element): void => {
    if (!managedOwnerContext) { Wizard.resetScope(row.slot); return; }
    if (element) managedOwnerContext.retireBranch(element);
    else for (const generation of row.managedGenerations ?? []) generation.retire();
    row.managedGenerations = undefined;
    row.element = undefined;
  };
  const dispose = () => {
    if (disposed.value) return;
    disposed.value = true;
    generation++;
    const errors: unknown[] = [];
    for (const row of current) {
      try { releaseRow(row); } catch (error) { errors.push(error); }
    }
    if (errors.length) throw new AggregateError(errors, "Keyed row cleanup failed.");
  };

  const install = async (nextSource: readonly unknown[], update: StateUpdate) => {
    const token = ++generation;
    const snapshot = [...nextSource];
    const keys = snapshot.map(item => options.key(item));
    validateKeyedListKeys(keys);
    const oldByKey = new Map(current.map(row => [row.key, row] as const));
    const nextRows: KeyedRowInstance[] = [];
    const newRows: KeyedRowInstance[] = [];
    for (let i = 0; i < snapshot.length; i++) {
      if (!update.isCurrent() || token !== generation || disposed.value) return;
      const key = keys[i]!;
      const old = oldByKey.get(key);
      if (old) {
        nextRows.push(old);
        continue;
      }
      const row = await prepareRow(snapshot[i], i, key, options, `${listId}-r${nextSlot++}`, budget, undefined, new Map([...catt.proposedValues, [sourceState, nextSource]]));
      if (!update.isCurrent() || token !== generation || disposed.value) {
        releaseRow(row);
        return;
      }
      nextRows.push(row);
      newRows.push(row);
    }
    const target = owner;
    if (!target || !target.isConnected || !update.isCurrent() || token !== generation || disposed.value) return;
    const existingElements = validateDirectRows(target, current, listId);
    const rowElements = new Map(current.map((row, index) => [row, existingElements[index]!] as const));
    const requiredKey = focusedKey(target, current, rowElements);
    const plan = planKeyedList(current.map(row => row.key), keys, requiredKey !== undefined && keys.includes(requiredKey) ? requiredKey : undefined);
    const additions = new Map<KeyedRowInstance, Element>();
    for (const row of newRows) {
      const element = parseKeyedRow(target, row);
      additions.set(row, element);
      rowElements.set(row, element);
    }
    const matchedKeys = new Set(plan.matchedKeys);
    const retainedRows = current.filter(row => matchedKeys.has(row.key));
    const cleanupErrors: unknown[] = [];
    // Publish the new ownership map before cleanup or setup can re-enter.
    committing = true;
    try {
      current = nextRows;
      for (const row of plan.removedKeys.map(key => oldByKey.get(key)!).filter(Boolean)) {
        const element = rowElements.get(row);
        element?.remove();
        rowElements.delete(row);
        row.element = element;
      }
      const station = new Set(plan.stationaryIndices);
      let anchor: Element | null = null;
      for (let i = nextRows.length - 1; i >= 0; i--) {
        const row = nextRows[i]!;
        const element = additions.get(row) ?? rowElements.get(row);
        if (!element) throw new Error("A keyed row lost its direct owned element before commit.");
        if (!station.has(i) || !element.isConnected || element.parentElement !== target) {
          moveOwnedRow(target, element, anchor);
        }
        row.element = element;
        anchor = element;
      }
      for (const row of plan.removedKeys.map(key => oldByKey.get(key)!).filter(Boolean)) {
        try { releaseRow(row); } catch (error) { cleanupErrors.push(error); }
      }
      for (let i = 0; i < current.length; i++) {
        const row = current[i]!;
        if (!oldByKey.has(row.key)) continue;
        batch(() => {
          if (!Object.is(row.item.value, snapshot[i])) row.item.value = snapshot[i];
          if (row.index.value !== i) row.index.value = i;
        });
      }
      // Setup belongs to the row lifetime, not the emission that created it.
      // A later generation can retain and await the same promise, or remove
      // the row without waiting for a user callback to settle.
      for (const row of current.filter(row => !row.activated && !row.setup)) {
        const ownsRow = () => !disposed.value && owner === target && target.isConnected && current.includes(row);
        const stagedItem = row.item.value;
        const stagedIndex = row.index.value;
        const handleFailure = (error: unknown) => {
          if (!ownsRow()) return;
          rowElements.get(row)?.remove();
          rowElements.delete(row);
          current = current.filter(existing => existing !== row);
          try { releaseRow(row); }
          catch (cleanupError) { throw new AggregateError([error, cleanupError], "Keyed row setup and cleanup failed."); }
          throw error;
        };
        const setupManaged = (): Promise<void> => {
          const element = row.element;
          if (!element || !managedOwnerContext) return Promise.resolve();
          const context = managedOwnerContext;
          let pending = true;
          let abandoned = false;
          let resumed = false;
          let retired = false;
          let retryQueued = false;
          const entries = row.oz.partitionByContentTarget(element as ParentNode & { readonly nodeType: number }, element).map(partition => {
            const branch = partition.target ?? element;
            const bound = partition.plan.bindRendererGeneration(element as ParentNode & { readonly nodeType: number }, undefined, false, context);
            const wrapper: RendererBindingGeneration = {
              root: bound.root,
              get ready() { return bound.ready; },
              get preinstalled() { return bound.preinstalled; },
              registrationsFor(source) { return bound.registrationsFor?.(source) ?? []; },
              pause() {
                if (pending) abandoned = true;
                if (abandoned) resumed = false;
                bound.pause();
              },
              resume() {
                if (retired) return;
                if (abandoned) { resumed = true; queueRetry(); }
                else bound.resume();
              },
              adopt() { bound.adopt?.(); },
              retire() { retired = true; bound.retire(); },
            };
            context.registerBranch(branch, wrapper);
            return { branch, wrapper, bound };
          });
          row.managedGenerations = entries.map(entry => entry.wrapper);
          const retireAttempt = () => {
            for (const { branch, wrapper } of entries) context.retireGeneration(branch, wrapper);
          };
          const queueRetry = () => {
            if (retryQueued) return;
            retryQueued = true;
            row.setup = attempt.then(() => {
              retryQueued = false;
              if (!abandoned || !resumed || retired || !ownsRow()) return;
              retireAttempt();
              return setupManaged();
            }).catch(handleFailure);
            void row.setup.catch(() => {});
          };
          const attempt = (async () => {
            try {
              await Promise.all(entries.map(entry => entry.bound.ready));
              pending = false;
              if (abandoned || !ownsRow()) { abandoned = true; if (resumed) queueRetry(); return; }
              for (const entry of entries) entry.bound.resume();
              row.activated = true;
            } catch (error) {
              pending = false;
              if (abandoned || !ownsRow()) { abandoned = true; if (resumed) queueRetry(); return; }
              retireAttempt();
              throw error;
            }
          })();
          return attempt;
        };
        const setup = managedOwnerContext ? setupManaged() : Wizard.RPS(row.oz, ownsRow).then(async () => {
          if (!ownsRow()) return;
          row.activated = true;
          // A ready callback can delay binding installation while newer list
          // generations publish inputs. Replay only values changed during setup.
          batch(() => {
            if (!Object.is(stagedItem, row.item.value)) row.item.value = row.item.value;
            if (stagedIndex !== row.index.value) row.index.value = row.index.value;
          });
          await Promise.all([row.item.flush(), row.index.flush()]);
        });
        row.setup = setup.catch(handleFailure);
        // The creating emission can be cancelled before it awaits this promise.
        void row.setup.catch(() => {});
      }
    } finally {
      committing = false;
      void drainQueuedUpdates();
    }
    const work = [
      ...retainedRows.map(row => Promise.all([row.item.flush(), row.index.flush()])),
      ...nextRows.map(row => row.setup).filter((setup): setup is Promise<void> => !!setup),
    ];
    const results = await Promise.allSettled(work);
    const errors = [...cleanupErrors, ...results.filter((result): result is PromiseRejectedResult => result.status === "rejected").map(result => result.reason)];
    if (errors.length === 1) throw errors[0];
    if (errors.length) throw new AggregateError(errors, "One or more keyed row cleanups or setups failed.");
  };

  async function drainQueuedUpdates() {
    if (drainingQueue) return;
    drainingQueue = true;
    try {
      while (queued.length) {
        const pending = queued.shift()!;
        try { await pending.run(); pending.resolve(); }
        catch (error) { pending.reject(error); }
      }
    } finally {
      drainingQueue = false;
      if (queued.length) void drainQueuedUpdates();
    }
  }

  const updateSource = async function (this: Elements, next: readonly unknown[], update: StateUpdate) {
    if (disposed.value) return;
    if (owner && owner !== this) throw new Error("Keyed list owner changed before teardown.");
    owner = this;
    if (committing) await new Promise<void>((resolve, reject) => {
      queued.push({ run: () => install(next, update), resolve, reject });
    });
    else await install(next, update);
  };
  // Preserve the source owner as a first-class managed registration as well as
  // the legacy scoped subscription used by standalone Wizard staging.
  catt.addBinding({
    source: sourceState,
    callback: updateSource,
    phase: "update",
    nodeKey: listId,
    setup: sourceState.call(updateSource, `${listId}_keyed_source`),
    setupIdentity: {},
  });
  const ownerToken = {};
  catt.addOwner(listId, (element, managed = false, ownerContext) => {
    owner = element;
    managedOwnerContext = managed ? ownerContext : undefined;
    validateDirectRows(element, current, listId);
    const directRows = Array.from(element.children);
    for (let index = 0; index < current.length; index++) {
      current[index]!.element = directRows[index]!;
      current[index]!.activated = true;
    }
    const stop = managed ? () => {} : sourceState.callScoped(element, ownerToken, updateSource);
    return () => {
      if (owner === element) owner = undefined;
      stop();
      dispose();
    };
  });
  return rows.map(row => row.html).join("");
}

async function prepareInitialRows(
  source: readonly unknown[],
  options: ReturnType<typeof getKeyedListDescriptor<unknown>>["options"],
  listId: string,
  budget?: OutputBudget,
  signal?: AbortSignal,
  proposedValues?: ReadonlyMap<object, unknown>,
): Promise<KeyedRowInstance[]> {
  signal?.throwIfAborted();
  if (!Array.isArray(source)) throw new TypeError("keyed() source value must be an array.");
  const snapshot = [...source];
  const keys: KeyedListKey[] = [];
  for (const item of snapshot) {
    signal?.throwIfAborted();
    keys.push(options.key(item));
  }
  validateKeyedListKeys(keys);
  const rows: KeyedRowInstance[] = [];
  for (let index = 0; index < snapshot.length; index++) {
    signal?.throwIfAborted();
    rows.push(await prepareRow(snapshot[index], index, keys[index]!, options, `${listId}-r${index}`, budget, signal, proposedValues));
  }
  return rows;
}

async function prepareRow(
  item: unknown,
  index: number,
  key: KeyedListKey,
  options: ReturnType<typeof getKeyedListDescriptor<unknown>>["options"],
  slot: string,
  budget?: OutputBudget,
  signal?: AbortSignal,
  proposedValues?: ReadonlyMap<object, unknown>,
): Promise<KeyedRowInstance> {
  signal?.throwIfAborted();
  const itemState = new Stateful(item, { equals: false });
  const indexState = new Stateful(index, { equals: false });
  const rendered = await options.render({ item: itemState as IStateful<unknown>, index: indexState });
  signal?.throwIfAborted();
  if (!(rendered instanceof DOM) || !rendered.tag) throw new TypeError("Each keyed row must render one concrete DOM element.");
  if (hasAttributeName(Object.keys(rendered.attr), "data-yv-key") || hasAttributeName(Object.keys(rendered.attr), "data-yv-row")) throw new TypeError("The data-yv-key and data-yv-row attributes are reserved by Yvee.");
  const row = new DOM(rendered.tag, { ...rendered.attr, "data-yv-key": encodeKeyedListKey(key) }, rendered.ctx);
  const result = await renderDomWithBudget(row, Idm.fromId(`${slot}-0`, undefined, true, slot), budget, signal, proposedValues);
  signal?.throwIfAborted();
  return { key, slot, item: itemState, index: indexState, html: result.ctx, oz: result.oz, activated: false, element: undefined, managedGenerations: undefined };
}

function hasAttributeName(names: Iterable<string>, target: string) {
  for (const name of names) if (name.toLowerCase() === target) return true;
  return false;
}

function validateDirectRows(parent: Elements, rows: readonly KeyedRowInstance[], listId: string): Element[] {
  const elements = Array.from(parent.children);
  if (parent.getAttribute("data-yv-keyed") !== listId || parent.childNodes.length !== rows.length || elements.length !== rows.length || elements.some((element, index) => element.getAttribute("data-yv-key") !== encodeKeyedListKey(rows[index]!.key) || element.getAttribute("data-yv-row") !== rows[index]!.slot)) {
    throw new Error("Keyed list direct children changed or were repaired by the browser parser.");
  }
  return elements;
}

function parseKeyedRow(parent: Elements, row: KeyedRowInstance): Element {
  const range = document.createRange();
  range.selectNodeContents(parent);
  const fragment = range.createContextualFragment(row.html);
  if (fragment.childNodes.length !== 1 || fragment.firstElementChild?.getAttribute("data-yv-key") !== encodeKeyedListKey(row.key) || fragment.firstElementChild?.getAttribute("data-yv-row") !== row.slot) {
    throw new TypeError("A keyed row must parse to exactly one direct element with its reserved key marker.");
  }
  return fragment.firstElementChild;
}

function focusedKey(parent: Elements, rows: readonly KeyedRowInstance[], rowElements: ReadonlyMap<KeyedRowInstance, Element>): KeyedListKey | undefined {
  const active = parent.ownerDocument.activeElement;
  const row = rows.find(candidate => {
    const element = rowElements.get(candidate);
    return !!element && !!active && (element === active || element.contains(active));
  });
  return row?.key;
}

function moveOwnedRow(parent: Elements, row: Element, anchor: Element | null) {
  const moveBefore = (parent as Elements & { moveBefore?: (node: Node, child: Node | null) => void }).moveBefore;
  if (moveBefore && row.isConnected && parent.isConnected && row.ownerDocument === parent.ownerDocument) moveBefore.call(parent, row, anchor);
  else parent.insertBefore(row, anchor);
}

export class CTX {
  closing: string;
  private budget: OutputBudget | undefined;
  private signal: AbortSignal | undefined;
  constructor(
    public tag: string = "",
    public ctx: DOMContext[],
  ) {
    const selfClosing = hasTag(tag);
    this.closing = selfClosing ? "" : `</${tag}>`;
  }
  static withBudget(tag: string, ctx: DOMContext[], budget?: OutputBudget, signal?: AbortSignal) {
    const context = new CTX(tag, ctx);
    context.budget = budget;
    context.signal = signal;
    return context;
  }
  private async process(
    catt: CATT,
    ctx: DOMContext[] = this.ctx,
    inner: string[] = [],
  ) {
    const direct = flattenDirectChildren(ctx);
    const keyedChildren = direct.filter(isKeyedList);
    if (keyedChildren.length) {
      if (keyedChildren.length !== 1 || direct.length !== 1) {
        throw new TypeError("A keyed list must be the only direct child of its list element.");
      }
      inner.push(await renderKeyedList(keyedChildren[0]!, catt, this.budget, this.signal));
      return inner.join("");
    }
    for (const ct of ctx) {
      this.signal?.throwIfAborted();
      const resolved = await Promise.resolve(ct);
      this.signal?.throwIfAborted();
      await processCTXWithBudget(resolved, ctx.length, catt, inner, this.budget, this.signal);
    }
    return inner.join("");
  }
  async get(catt: CATT) {
    this.signal?.throwIfAborted();
    const elementId = catt.xid;
    if (this.tag && (catt.events.size || catt.states.length)) catt.id = elementId;
    const openingPrefix = this.tag ? `<${this.tag}` : "";
    const initialAttributeKeys = new Set(catt.map.keys());
    const initialAttributes = this.budget && this.tag
      ? (() => {
          this.budget!.reserveSpan(openingPrefix);
          const attributes = catt.renderAttrBudgeted(this.budget!);
          this.budget!.reserveSpan(">");
          return attributes;
        })()
      : undefined;
    let ctx: string;
    const rawTag = this.tag.toLowerCase();
    if (rawTag === "script" || rawTag === "style") {
      const flatten = async (value: unknown): Promise<string> => {
        this.signal?.throwIfAborted();
        const resolved = await value;
        this.signal?.throwIfAborted();
        if (Array.isArray(resolved)) {
          let combined = "";
          for (const child of resolved) {
            this.signal?.throwIfAborted();
            combined += await flatten(child);
          }
          return combined;
        }
        if (typeof resolved === "function") {
          this.signal?.throwIfAborted();
          return flatten(resolved());
        }
        if (resolved == null) return "";
        if (typeof resolved !== "string" && typeof resolved !== "number") throw new TypeError("Inline script/style children must be static text.");
        const text = String(resolved);
        this.budget?.reserveSpan(text);
        return text;
      };
      ctx = inlineContent(rawTag, await flatten(this.ctx));
    } else ctx = await this.process(catt);

    this.signal?.throwIfAborted();
    // Descendant traversal can discover state/event bindings that were not
    // visible while attributes were first populated. Give this owner the ID
    // those bindings need before late attributes and OZ registration are read.
    const needsLateOwnerId = catt.scoped
      ? !catt.map.has("data-yv-node")
      : catt.id === undefined;
    if (this.tag && needsLateOwnerId && (catt.events.size || catt.states.length)) {
      catt.id = elementId;
    }

    const lateAttributes = this.budget && this.tag
      ? catt.renderAttrBudgeted(this.budget, initialAttributeKeys)
      : "";
    const opening = this.tag
      ? `${openingPrefix}${initialAttributes === undefined ? catt.attr : initialAttributes + lateAttributes}>`
      : "";

    if (!this.tag) return ctx;
    if (hasTag(this.tag)) {
      if (ctx) throw new TypeError(`<${this.tag}> cannot contain child content.`);
      return opening;
    }

    //
    const closing = this.closing;
    this.budget?.reserveSpan(closing);
    return `${opening}${ctx}${closing}`;
  }
}
