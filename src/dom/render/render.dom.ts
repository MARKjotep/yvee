import { renderDomWithBudget, type RenderedDOM } from "./ctx.dom";
import { Idm } from "./idm.dom";
import type { maybePromise } from "@/utils";
import type { DOM } from "./node.dom";

export * from "../attr/attr.dom";
export { renderDomWithBudget, type RenderedDOM };

export type renderedDom = RenderedDOM;

export async function renderDom(
  node: maybePromise<DOM>,
  pid: Idm | string = new Idm(),
): Promise<RenderedDOM> {
  return renderDomWithBudget(node, pid);
}
