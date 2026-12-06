import { Idm } from "@/dom/render/idm.dom";
import { renderDom } from "@/dom/dom.dom";
import { DOM, dom } from "@/dom/render/node.dom";
import { Wizard } from "@/dom/render/oz.dom";
import type { ManagedRouteBodyOwner, RendererBindingGeneration } from "@/dom/render/route-ownership.dom";
import type { IStateful } from "@/core/core.core";
import type { Layout, LayoutContext } from "../app/types";
import type { StagedHeadCleanup } from "../rendering/head/browser";
import { captureConnectedStyle, restoreConnectedStyle, setConnectedStyle } from "../rendering/head/stylesheets";
export type { Layout } from "../app/types";

interface MountOptions {
  element: HTMLElement;
  id: string;
  className?: string | string[];
  root: IStateful<unknown[]>;
  layout?: Layout;
  layoutContext: LayoutContext;
  hydrate?: boolean;
  nonce?: string;
  isCurrent?: () => boolean;
  signal?: AbortSignal;
  stagedHead?: StagedHeadCleanup;
  owner?: ManagedRouteBodyOwner;
}

export async function mountRoot({ element, id, className, root, layout, layoutContext, hydrate = true, nonce, isCurrent, signal, stagedHead, owner }: MountOptions): Promise<RendererBindingGeneration | undefined> {
  const content = layout ? await layout(root, layoutContext) : root;
  if (isCurrent && !isCurrent()) return;
  const tree = content instanceof DOM
    ? content
    : <main class={className}>{content}</main>;

  const rendered = await renderDom(tree, new Idm(element.id || id, 0, nonce));
  if (isCurrent && !isCurrent()) return;
  const template = document.createElement("template");
  template.innerHTML = rendered.ctx;
  const matches = hydrate && element.innerHTML === template.innerHTML;
  const previousChildren = Array.from(element.childNodes);
  const rootHeadNodes = stagedHead && element === document.body
    ? Array.from(document.head.querySelectorAll('[data-yv="root"]'))
    : [];
  const rootHeadPositions = rootHeadNodes.map(node => ({ node, parent: node.parentNode!, next: node.nextSibling }));
  const rootStyles = rootHeadNodes
    .filter((node): node is HTMLStyleElement | HTMLLinkElement => node instanceof HTMLStyleElement || (node instanceof HTMLLinkElement && node.rel.toLowerCase() === "stylesheet"))
    .map(captureConnectedStyle);
  const raceAbort = async (promise: Promise<unknown>) => {
    if (!signal) return promise;
    if (signal.aborted) throw new DOMException("Mount was aborted.", "AbortError");
    let remove = () => {};
    const aborted = new Promise<never>((_resolve, reject) => {
      const onAbort = () => reject(new DOMException("Mount was aborted.", "AbortError"));
      signal.addEventListener("abort", onAbort, { once: true });
      remove = () => signal.removeEventListener("abort", onAbort);
    });
    try { return await Promise.race([promise, aborted]); }
    finally { remove(); }
  };
  let generation: RendererBindingGeneration | undefined;
  try {
    if (stagedHead) {
      stagedHead.capturePrevious();
      rootStyles.forEach(style => setConnectedStyle(style, false));
      rootHeadNodes.filter(node => !rootStyles.some(style => style.node === node)).forEach(node => node.remove());
      stagedHead.install();
    }
    if (!matches) element.innerHTML = rendered.ctx;
    if (stagedHead && element.isConnected && typeof element.getBoundingClientRect === "function") element.getBoundingClientRect();
    if (isCurrent && !isCurrent()) throw new Error("Mount was superseded during installation.");
    if (owner) {
      generation = owner.bindInitial(rendered.oz, signal ?? new AbortController().signal);
      await raceAbort(generation.ready);
    } else {
      await raceAbort(Wizard.RPS(rendered.oz, () => (!isCurrent || isCurrent()) && !signal?.aborted));
    }
    if (isCurrent && !isCurrent()) throw new Error("Mount was superseded during binding.");
    if (stagedHead) await raceAbort(stagedHead.bind(() => (!isCurrent || isCurrent()) && !signal?.aborted));
    if (isCurrent && !isCurrent()) throw new Error("Mount was superseded during head binding.");
    rootHeadNodes.forEach(node => node.remove());
    return generation;
  } catch (error) {
    const errors: unknown[] = [error];
    const cleanup = (action: () => void) => { try { action(); } catch (failure) { errors.push(failure); } };
    cleanup(() => generation?.retire());
    cleanup(() => stagedHead?.());
    if (!isCurrent || isCurrent()) {
      for (const node of Array.from(element.childNodes)) cleanup(() => { element.removeChild(node); });
      previousChildren.forEach(node => cleanup(() => { element.appendChild(node); }));
      for (const { node, parent, next } of rootHeadPositions) {
        cleanup(() => { if (!node.isConnected) parent.insertBefore(node, next?.parentNode === parent ? next : null); });
      }
      rootStyles.forEach(style => cleanup(() => restoreConnectedStyle(style)));
      if (stagedHead && element.isConnected && typeof element.getBoundingClientRect === "function") cleanup(() => { element.getBoundingClientRect(); });
    }
    throw errors.length === 1 ? error : new AggregateError(errors, "Mount rollback failed.");
  }
}
