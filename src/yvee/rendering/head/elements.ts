import { renderDomWithBudget, type RenderedDOM } from "@/dom/render/render.dom";
import { Idm } from "@/dom/render/idm.dom";
import { OZ } from "@/dom/render/oz.dom";
import { DOM } from "@/dom/render/node.dom";
import type { DOMContext } from "@/dom/render/contracts.dom";
import type { OutputBudget } from "@/dom/render/output-budget.dom";

export async function renderHeadElements(
  elements: readonly DOM[],
  owner: string,
  idSeed: string,
  nonce?: string,
  budget?: OutputBudget,
  signal?: AbortSignal,
): Promise<RenderedDOM> {
  const idm = new Idm(idSeed, 0, nonce);
  const rendered = new OZ();
  const markup: string[] = [];
  let id: string | undefined;

  for (const element of elements) {
    signal?.throwIfAborted();
    const owned = await addHeadOwner(element, owner, signal);
    signal?.throwIfAborted();
    const node = await renderDomWithBudget(owned as DOM, idm, budget, signal);
    markup.push(node.ctx);
    rendered.push(node.oz);
    id = node.id ?? id;
  }

  return { ctx: markup.join(""), oz: rendered, id };
}

async function addHeadOwner(value: DOMContext, owner: string, signal?: AbortSignal): Promise<DOMContext> {
  signal?.throwIfAborted();
  const resolved = await Promise.resolve(value);
  signal?.throwIfAborted();
  if (Array.isArray(resolved)) {
    const children: DOMContext[] = [];
    for (const child of resolved) {
      signal?.throwIfAborted();
      children.push(await addHeadOwner(child, owner, signal));
    }
    return children;
  }
  if (!(resolved instanceof DOM)) return resolved as DOMContext;

  const children: DOMContext[] = [];
  for (const child of resolved.ctx) {
    signal?.throwIfAborted();
    children.push(await addHeadOwner(child, owner, signal));
  }
  const attr = resolved.tag
    ? { ...resolved.attr, "data-yv": owner }
    : resolved.attr;
  return new DOM(resolved.tag, attr, children);
}

