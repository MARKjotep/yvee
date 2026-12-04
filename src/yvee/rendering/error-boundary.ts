import { Stateful } from "@/core/state/stateful.core";
import { DOM } from "@/dom/render/node.dom";
import type { DOMAttr, DOMContext, DOMRenderable } from "@/dom/render/contracts.dom";

/** @experimental Props for the experimental component ErrorBoundary. */
export interface ErrorBoundaryProps extends DOMAttr {
  /** Lazily construct the protected subtree. Required so reset can retry it. */
  render: () => DOMContext;
  /** Render an error UI. The reset function retries the render callback. */
  fallback: (error: unknown, reset: () => Promise<void>) => DOMRenderable;
}

const boundaries = new WeakSet<DOM>();

/**
 * @experimental Component boundary for rejected async component construction
 * and promise-valued contexts in the returned DOM subtree.
 */
export async function ErrorBoundary(props: ErrorBoundaryProps): Promise<DOM> {
  if (Object.keys(props).some(name => name.toLowerCase() === "data-yv-error-boundary")) {
    throw new TypeError("The data-yv-error-boundary attribute is reserved.");
  }

  const { render, fallback, ...attributes } = props;
  let generation = 0;
  const content = new Stateful<DOMContext>(null);

  const reset = async () => {
    await attempt();
  };

  const showFallback = (error: unknown, token: number) => {
    if (token !== generation) return;
    content.value = fallback(error, reset);
  };

  const protect = async (value: unknown): Promise<unknown> => {
    if (value instanceof Promise) return protect(await value);
    if (Array.isArray(value)) return Promise.all(value.map(child => protect(child)));
    if (value instanceof DOM) {
      if (boundaries.has(value)) return value;
      return new DOM(value.tag, value.attr, await Promise.all(value.ctx.map(child => protect(child) as Promise<DOMContext>)));
    }
    return value;
  };

  const attempt = async () => {
    const token = ++generation;
    try {
      const result = await protect(await render()) as DOMContext;
      if (token === generation) content.value = result;
    } catch (error) {
      showFallback(error, token);
    }
  };

  await attempt();
  const boundary = new DOM("div", { ...attributes, "data-yv-error-boundary": "" }, [content]);
  boundaries.add(boundary);
  return boundary;
}
