import { DOM } from "@/dom/render/node.dom";
import type { DOMContext } from "@/dom/render/contracts.dom";
import type { HeadConfig } from "./config";

/** @experimental Props for the experimental {@link Seo} component. */
export type SeoProps = {
  title?: string;
  description?: string;
  canonical?: string;
  image?: string;
  index?: boolean;
};

/** @experimental Contribute route or app metadata to the managed document head. */
export function Seo(props: SeoProps): DOM {
  validateSeoProps(props);
  const attributes: Record<string, string | boolean> = {};
  for (const key of ["title", "description", "canonical", "image", "index"] as const) {
    const value = props[key];
    if (value !== undefined) attributes[`data-${key}`] = value;
  }
  return new DOM("yv-seo", attributes, []);
}

/** Resolve SEO markers after app and route heads have been combined. */
export async function resolveHeadSeo(config: HeadConfig): Promise<HeadConfig> {
  const allElements = asArray(config.elements);
  const defaultElementCount = Math.min(config.seoDefaultElementCount ?? 0, allElements.length);
  const defaultElements: DOM[] = [];
  const routeElements: DOM[] = [];
  const defaults = [...asArray(config.seo).slice(0, config.seoDefaultCount ?? 0)];
  const routeContributions: DOM[] = [...asArray(config.seo).slice(config.seoDefaultCount ?? 0)];
  for (const [index, element] of allElements.entries()) {
    const target = index < defaultElementCount ? defaultElements : routeElements;
    const contributions = index < defaultElementCount ? defaults : routeContributions;
    target.push(...await collect(element, contributions));
  }
  const elements = [...defaultElements, ...routeElements];

  const contributions = [...defaults, ...routeContributions];
  const defaultsValue: SeoProps = {};
  const routeValue: SeoProps = {};
  const defaultOrdinaryTitle = defaultElements.some(element => hasTag(element, "title"));
  const defaultOrdinaryDescription = defaultElements.some(element => hasDescription(element));
  const routeOrdinaryTitle = routeElements.some(element => hasTag(element, "title"));
  const routeOrdinaryDescription = routeElements.some(element => hasDescription(element));
  for (const contribution of defaults) Object.assign(defaultsValue, withoutOrdinaryOverrides(readMarker(contribution), defaultOrdinaryTitle, defaultOrdinaryDescription));
  for (const contribution of routeContributions) Object.assign(routeValue, withoutOrdinaryOverrides(readMarker(contribution), routeOrdinaryTitle, routeOrdinaryDescription));
  const effectiveDefaults = { ...defaultsValue };
  if (routeOrdinaryTitle) delete effectiveDefaults.title;
  if (routeOrdinaryDescription) delete effectiveDefaults.description;
  const values: SeoProps = {
    ...effectiveDefaults,
    ...(routeOrdinaryDescription ? { description: ordinaryDescription(routeElements) ?? routeValue.description } : {}),
    ...routeValue,
  };

  // Existing DOM title/description nodes remain authoritative so reactive
  // bindings keep their existing owner and update path.
  const managed: DOM[] = [];
  if (values.canonical) managed.push(new DOM("link", { rel: "canonical", href: values.canonical }, []));
  if (values.canonical) managed.push(meta("og:url", values.canonical));
  if (values.image) {
    managed.push(meta("og:image", values.image));
    managed.push(meta("twitter:card", "summary_large_image"));
  }
  if (values.title) managed.push(meta("og:title", values.title));
  if (values.description) managed.push(meta("og:description", values.description));
  if (values.index === false) managed.push(meta("robots", "noindex"));
  else if (values.index === true) managed.push(meta("robots", "index,follow"));

  const outputElements = [
    ...defaultElements.flatMap(element => stripManaged(element, values, routeOrdinaryTitle || routeValue.title !== undefined, routeOrdinaryDescription || routeValue.description !== undefined)),
    ...routeElements.flatMap(element => stripManaged(element, values, false, false, routeOrdinaryTitle, routeOrdinaryDescription)),
    ...managed,
  ];
  const effectiveDOMTitle = routeOrdinaryTitle || defaultOrdinaryTitle && routeValue.title === undefined;
  const effectiveDOMDescription = routeOrdinaryDescription || defaultOrdinaryDescription && routeValue.description === undefined;
  const title = routeOrdinaryTitle
    ? undefined
    : defaultOrdinaryTitle && routeValue.title === undefined
      ? undefined
      : effectiveDOMTitle
    ? undefined
    : config.seoTitleOrigin === "page"
      ? config.title
    : routeValue.title ?? config.title ?? values.title;
  const description = routeOrdinaryDescription
    ? undefined
    : defaultOrdinaryDescription && routeValue.description === undefined
      ? undefined
      : effectiveDOMDescription
    ? undefined
    : config.seoDescriptionOrigin === "page"
      ? config.description
    : routeValue.description ?? config.description ?? values.description;
  const ordinaryMeta = asArray(config.meta).filter(item => !managedMetaKeyFor(item.name, values));
  const ordinaryLinks = asArray(config.link).filter(item => !(values.canonical && String(item.rel).toLowerCase() === "canonical"));
  const { seo: _seo, title: _title, description: _description, ...base } = config;
  return {
    ...base,
    ...(title === undefined ? {} : { title }),
    ...(description === undefined ? {} : { description }),
    meta: ordinaryMeta,
    link: ordinaryLinks,
    elements: outputElements,
  };
}

async function collect(value: DOMContext, contributions: DOM[]): Promise<DOM[]> {
  const resolved = await Promise.resolve(value);
  if (Array.isArray(resolved)) {
    const result: DOM[] = [];
    for (const child of resolved) result.push(...await collect(child, contributions));
    return result;
  }
  if (!(resolved instanceof DOM)) return [];
  if (resolved.tag.toLowerCase() === "yv-seo") {
    contributions.push(resolved);
    return [];
  }
  const children: DOMContext[] = [];
  for (const child of resolved.ctx) {
    if (child instanceof DOM || Array.isArray(child) || isPromise(child)) {
      children.push(...await collect(child, contributions));
    } else children.push(child);
  }
  return [new DOM(resolved.tag, resolved.attr, children)];
}

function readMarker(marker: DOM): SeoProps {
  const attrs = marker.attr as Record<string, unknown>;
  return {
    ...(typeof attrs["data-title"] === "string" ? { title: attrs["data-title"] as string } : {}),
    ...(typeof attrs["data-description"] === "string" ? { description: attrs["data-description"] as string } : {}),
    ...(typeof attrs["data-canonical"] === "string" ? { canonical: attrs["data-canonical"] as string } : {}),
    ...(typeof attrs["data-image"] === "string" ? { image: attrs["data-image"] as string } : {}),
    ...(typeof attrs["data-index"] === "boolean" ? { index: attrs["data-index"] as boolean } : {}),
  };
}

function validateSeoProps(props: SeoProps) {
  for (const field of ["canonical", "image"] as const) {
    const value = props[field];
    if (value === undefined) continue;
    let url: URL;
    try { url = new URL(value); }
    catch { throw new TypeError(`Seo ${field} must be an absolute HTTP(S) URL.`); }
    if (!/^https?:$/.test(url.protocol) || url.username || url.password) {
      throw new TypeError(`Seo ${field} must be an absolute HTTP(S) URL without credentials.`);
    }
  }
}

function meta(name: string, content: string) {
  const key = name.startsWith("og:") ? "property" : "name";
  return new DOM("meta", { [key]: name, content }, []);
}

function hasTag(element: DOM, tag: string): boolean {
  return element.tag.toLowerCase() === tag || element.ctx.some(child => child instanceof DOM
    ? hasTag(child, tag)
    : Array.isArray(child) && child.some(nested => nested instanceof DOM && hasTag(nested, tag)));
}

function hasDescription(element: DOM): boolean {
  const attrs = element.attr as Record<string, unknown>;
  if (element.tag.toLowerCase() === "meta" && String(attrs.name ?? "").toLowerCase() === "description") return true;
  return element.ctx.some(child => child instanceof DOM
    ? hasDescription(child)
    : Array.isArray(child) && child.some(nested => nested instanceof DOM && hasDescription(nested)));
}

function stripManaged(element: DOM, values: SeoProps, removeTitle = false, removeDescription = false, preserveTitle = false, preserveDescription = false): DOM[] {
  const attrs = element.attr as Record<string, unknown>;
  if (preserveTitle && element.tag.toLowerCase() === "title") return [element];
  if (preserveDescription && element.tag.toLowerCase() === "meta" && String(attrs.name ?? "").toLowerCase() === "description") return [element];
  if (removeTitle && element.tag.toLowerCase() === "title") return [];
  if (removeDescription && element.tag.toLowerCase() === "meta" && String(attrs.name ?? "").toLowerCase() === "description") return [];
  if (isManagedElement(element, values)) return [];
  const children: DOMContext[] = [];
  for (const child of element.ctx) {
    if (child instanceof DOM) children.push(...stripManaged(child, values, removeTitle, removeDescription, preserveTitle, preserveDescription));
    else if (Array.isArray(child)) {
      const nested: DOMContext[] = [];
      for (const value of child) nested.push(...(value instanceof DOM ? stripManaged(value, values, removeTitle, removeDescription, preserveTitle, preserveDescription) : [value]));
      children.push(nested);
    } else children.push(child);
  }
  return [new DOM(element.tag, element.attr, children)];
}

function ordinaryDescription(elements: DOM[]): string | undefined {
  for (const element of elements) {
    const attrs = element.attr as Record<string, unknown>;
    if (element.tag.toLowerCase() === "meta" && String(attrs.name ?? "").toLowerCase() === "description" && typeof attrs.content === "string") return attrs.content;
    for (const child of element.ctx) {
      if (child instanceof DOM) {
        const value = ordinaryDescription([child]);
        if (value !== undefined) return value;
      }
    }
  }
  return undefined;
}

function withoutOrdinaryOverrides(value: SeoProps, title: boolean, description: boolean): SeoProps {
  const result = { ...value };
  if (title) delete result.title;
  if (description) delete result.description;
  return result;
}

function isManagedElement(element: DOM, values: SeoProps) {
  const attrs = element.attr as Record<string, unknown>;
  return element.tag.toLowerCase() === "meta" && managedMetaKeyFor(attrs.name ?? attrs.property, values) ||
    element.tag.toLowerCase() === "link" && values.canonical !== undefined && String(attrs.rel).toLowerCase() === "canonical";
}

function managedMetaKeyFor(value: unknown, seo: SeoProps) {
  const key = String(value).toLowerCase();
  if (key === "description" || key === "og:description") return seo.description !== undefined;
  if (key === "robots") return seo.index !== undefined;
  if (key === "og:url") return seo.canonical !== undefined;
  if (key === "og:image" || key === "twitter:card") return seo.image !== undefined;
  if (key === "og:title") return seo.title !== undefined;
  return false;
}

function asArray<T>(value: T | T[] | undefined): T[] {
  return value === undefined ? [] : Array.isArray(value) ? value : [value];
}

function isPromise(value: unknown): value is Promise<unknown> {
  return typeof value === "object" && value !== null && "then" in value && typeof value.then === "function";
}
