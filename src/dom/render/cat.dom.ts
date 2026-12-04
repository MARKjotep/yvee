import { validateAttribute } from "../../core/util/attribute-validation.core";
import { escapeHTML } from "./escape.dom";
import { Mapper, reCamel } from "@/utils";
import { Idm } from "./idm.dom";
import { OZ } from "./oz.dom";
import type { OutputBudget } from "./output-budget.dom";
import { attr_value, attr_value_spanned } from "@/dom/attr/value.dom";
import type { Stateful } from "@/core/state/stateful.core";
import type { Elements } from "@/core/util/element.core";
import type { ManagedRendererOwnerContext, RendererContentTarget } from "./route-ownership.dom";

/** Private source-preserving description of one renderer binding in a plan. */
export interface RendererBindingPlan<T = unknown> {
  readonly source: Stateful<T>;
  readonly callback: (this: Elements, value: T, update: import("@/core/state/stateful.core").StateUpdate) => unknown;
  readonly phase: "update" | "loaded";
  readonly nodeKey: string;
  readonly setup: (id: string) => Promise<() => void>;
  readonly setupIdentity: object;
  /** Absent for bindings that belong to the element rather than its children. */
  readonly contentTarget?: RendererContentTarget<T>;
}

interface DeferredAttributeValue {
  readonly __boundedAttributeValue: true;
  readonly value: unknown;
  readonly attributeName?: string;
}
type AttributeSegment = string | DeferredAttributeValue;

const isDeferredAttributeValue = (value: AttributeSegment): value is DeferredAttributeValue =>
  typeof value === "object" && value !== null && value.__boundedAttributeValue === true;

export class CATT {
  map: Mapper<string, AttributeSegment[]> = new Mapper();
  states: ((id: string) => Promise<() => void>)[] = [];
  /** Binding metadata accompanies legacy closures until managed acquisition is wired. */
  bindingPlans: RendererBindingPlan<any>[] = [];
  events: Mapper<string, (...arg: any) => any> = new Mapper();
  OZ: OZ;
  private internalId?: string;
  scoped = false;
  boundedAttributes = false;
  proposedValues: ReadonlyMap<object, unknown> = new Map();
  constructor(
    public xid: string,
    public IDM = new Idm(),
    _OZ?: OZ,
  ) {
    this.OZ = _OZ ?? new OZ();
    this.scoped = IDM.scopedTargets;
  }
  ownerTag = "";
  addOwner(id: string, activate: (element: import("@/core/util/element.core").Elements, managed?: boolean, ownerContext?: ManagedRendererOwnerContext) => () => void) {
    this.OZ.addOwner(id, activate);
  }
  addBinding<T>(binding: RendererBindingPlan<T>) {
    this.bindingPlans.push(binding);
    return this;
  }
  stateValue<T>(state: Stateful<T>): T {
    return (this.proposedValues.has(state) ? this.proposedValues.get(state) : state.value) as T;
  }
  setScopedRow(id: string) {
    if (this.map.has("data-yv-row")) throw new TypeError("The data-yv-row attribute is reserved by Yvee.");
    this.map.set("data-yv-row", [escapeHTML(id)]);
  }
  attr_push(key: string, val: any, pre?: string) {
    const ky = pre ?? key;
    validateAttribute(ky, undefined);
    if (
      pre === "style" &&
      !/^(?:--[A-Za-z0-9_-]+|-?[A-Za-z][A-Za-z0-9-]*)$/.test(key)
    ) {
      return;
    }
    if (!this.map.has(ky)) this.map.set(ky, []);
    if (pre) this.map.get(ky)!.push(`${reCamel(key)}:`, val, ";");
    else this.map.get(ky)!.push(val);
  }
  get attr(): string {
    let _attr_arr: string[] = [""];
    this.map.forEach((v, k) => {
      const vv = v.map((part) => isDeferredAttributeValue(part) ? attr_value(part.value, part.attributeName) : part).join("");
      _attr_arr.push(vv ? `${k}="${vv}"` : k);
    });
    return _attr_arr.join(" ");
  }
  /** Serialize and charge the complete attribute sequence in document order. */
  renderAttrBudgeted(budget: OutputBudget, skipKeys: ReadonlySet<string> = new Set()): string {
    let output = "";
    this.map.forEach((values, key) => {
      if (skipKeys.has(key)) return;
      const prefix = ` ${key}`;
      budget.reserveSpan(prefix);
      output += prefix;
      if (!values.length) {
        return;
      }
      const checkpoint = budget.checkpoint();
      const openQuote = '="';
      budget.reserveSpan(openQuote);
      let valueOutput = "";
      for (const value of values) {
        if (isDeferredAttributeValue(value)) {
          attr_value_spanned(value.value, value.attributeName, span => {
            budget.reserveSpan(span);
            valueOutput += span;
          });
        } else {
          budget.reserveSpan(value);
          valueOutput += value;
        }
      }
      if (!valueOutput) {
        budget.rollback(checkpoint);
        return;
      }
      output += openQuote + valueOutput;
      budget.reserveSpan('"');
      output += '"';
    });
    return output;
  }
  set id(id: string) {
    if (this.scoped) {
      if (this.map.has("data-yv-node")) throw new TypeError("The data-yv-node attribute is reserved by Yvee.");
      this.internalId = id;
      this.map.set("data-yv-node", [escapeHTML(id)]);
      this.OZ.addScopedTarget(id, this.IDM.scopedRow);
      return;
    }
    if (!this.map.has("id")) {
      this.internalId = id;
      this.map.set("id", [escapeHTML(id)]);
    }
  }
  get id(): string | undefined {
    return this.internalId ?? this.map.get("id")?.join("");
  }
  setId(id: string) {
    this.internalId = id;
  }
}
