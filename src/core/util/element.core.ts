export type Elements =
  | HTMLElementTagNameMap[keyof HTMLElementTagNameMap]
  | SVGElementTagNameMap[keyof SVGElementTagNameMap];

export type TagNames = keyof HTMLElementTagNameMap | keyof SVGElementTagNameMap;

export interface RootedElementLookupOptions {
  /** Treat absence as a bind failure. Defaults to true. */
  readonly required?: boolean;
  /** Exclude stable nested mount roots and their descendants from parent lookup. */
  readonly excludeRoots?: readonly Element[];
}

/** Resolve an ID or Yvee scoped-node marker only inside a captured tree root. */
export function resolveElementInRoot(
  root: ParentNode & { readonly nodeType: number },
  key: string,
  options: RootedElementLookupOptions = {},
): Elements | undefined {
  const escaped = key.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  const selector = `[id="${escaped}"], [data-yv-node="${escaped}"]`;
  const candidates = new Set<Element>();
  const rootElement = root.nodeType === 1 ? root as Element : undefined;
  if (rootElement?.matches(selector)) candidates.add(rootElement);
  for (const element of Array.from(root.querySelectorAll(selector))) candidates.add(element);
  const excluded = options.excludeRoots ?? [];
  const matches = [...candidates].filter(element =>
    !excluded.some(boundary => boundary === element || boundary.contains(element)),
  );
  if (matches.length > 1) throw new Error(`DOM target '${key}' is duplicated in the captured root.`);
  if (!matches.length) {
    if (options.required !== false) throw new Error(`DOM target '${key}' is missing from the captured root.`);
    return;
  }
  return matches[0] as Elements;
}

const ElementIds = new Map<string, Elements>();
const ScopedElementIds = new Map<string, Elements>();
const ScopedElementKeys = new Set<string>();
const scopedElementOwners = new Map<string, object>();

export function registerScopedElement(key: string, element: Elements) {
  const owner = {};
  ScopedElementKeys.add(key);
  ScopedElementIds.set(key, element);
  scopedElementOwners.set(key, owner);
  return () => {
    if (scopedElementOwners.get(key) !== owner) return;
    scopedElementOwners.delete(key);
    ScopedElementIds.delete(key);
    ScopedElementKeys.delete(key);
  };
}

export function reserveScopedElement(key: string) { ScopedElementKeys.add(key); }
export function clearScopedElement(key: string) { ScopedElementIds.delete(key); }

export function unregisterScopedElement(key: string) {
  ScopedElementIds.delete(key);
  ScopedElementKeys.delete(key);
  scopedElementOwners.delete(key);
}

export const getElementById = (key: string): Elements | undefined => {
  if (typeof document === "undefined") return;
  if (ScopedElementKeys.has(key)) {
    const scoped = ScopedElementIds.get(key);
    if (scoped?.isConnected && scoped.getAttribute("data-yv-node") === key) return scoped;
    ScopedElementIds.delete(key);
    return;
  }
  const cached = ElementIds.get(key);
  if (cached?.isConnected && cached.id === key) return cached;
  ElementIds.delete(key);
  const element = document.getElementById(key);
  if (!element) return;
  ElementIds.set(key, element);
  return element;
};

export function IDNotConnected(): string[] {
  const ids: string[] = [];
  for (const [id, element] of ElementIds) {
    if (!element.isConnected || element.id !== id) {
      ids.push(id);
      ElementIds.delete(id);
    }
  }
  return ids;
}
