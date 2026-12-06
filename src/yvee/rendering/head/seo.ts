import { DOM } from "@/dom/render/node.dom";
import type { DOMContext } from "@/dom/render/contracts.dom";
import type { IStateful } from "@/core/state/stateful.core";
import type { HeadConfig } from "./config";

/** @experimental Props for the experimental {@link Seo} component. */
export type SeoProps = {
  title?: string;
  description?: string;
  canonical?: string;
  image?: string;
  index?: boolean;
  precedence?: "page" | "managed" | "mirror";
  imageMetadata?: { width?: number; height?: number; type?: string; alt?: string };
  type?: string;
  locale?: string;
  twitterSite?: string;
  twitterCreator?: string;
  themeColor?: string | { default?: string; light?: string; dark?: string };
  alternates?: readonly { hreflang: string; href: string }[];
};

/** @experimental Contribute route or app metadata to the managed document head. */
export function Seo(props: SeoProps): DOM {
  validateSeoProps(props);
  const attributes: Record<string, string | boolean> = {};
  for (const key of ["title", "description", "canonical", "image", "index", "precedence", "imageMetadata", "type", "locale", "twitterSite", "twitterCreator", "themeColor", "alternates"] as const) {
    const value = props[key];
    if (value !== undefined) attributes[`data-${key}`] = typeof value === "object" || key === "themeColor" ? JSON.stringify(value) : value;
  }
  return new DOM("yv-seo", attributes, []);
}

/** Resolve SEO markers after app and route heads have been combined. */
export async function resolveHeadSeo(config: HeadConfig): Promise<HeadConfig> {
  for (const [index, item] of asArray(config.seo).entries()) {
    if (!(item instanceof DOM) || item.tag.toLowerCase() !== "yv-seo") throw new TypeError(`HeadConfig seo[${index}] must be a yv-seo marker DOM.`);
  }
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
  const defaultsValue: SeoProps = {};
  const routeValue: SeoProps = {};
  const defaultOrdinaryTitle = defaultElements.some(element => hasTag(element, "title"));
  const defaultOrdinaryDescription = defaultElements.some(element => hasDescription(element));
  const routeOrdinaryTitle = routeElements.some(element => hasTag(element, "title"));
  const routeOrdinaryDescription = routeElements.some(element => hasDescription(element));
  for (const contribution of defaults) Object.assign(defaultsValue, readMarker(contribution));
  for (const contribution of routeContributions) Object.assign(routeValue, readMarker(contribution));
  const ordinaryTitle = routeOrdinaryTitle ? ordinaryText(routeElements, "title") : defaultOrdinaryTitle ? ordinaryText(defaultElements, "title") : undefined;
  const ordinaryDesc = routeOrdinaryDescription ? ordinaryDescription(routeElements) : defaultOrdinaryDescription ? ordinaryDescription(defaultElements) : undefined;
  const ordinaryTitleState = routeOrdinaryTitle ? ordinaryState(routeElements, "title") : defaultOrdinaryTitle ? ordinaryState(defaultElements, "title") : undefined;
  const ordinaryDescriptionState = routeOrdinaryDescription ? ordinaryState(routeElements, "description") : defaultOrdinaryDescription ? ordinaryState(defaultElements, "description") : undefined;
  const precedence = routeValue.precedence ?? defaultsValue.precedence ?? "mirror";
  const managedTitle = routeValue.title ?? defaultsValue.title;
  const managedDescription = routeValue.description ?? defaultsValue.description;
  const selectedTitle = precedence === "managed"
    ? managedTitle ?? ordinaryTitle
    : precedence === "page"
      ? ordinaryTitle ?? routeValue.title ?? defaultsValue.title
      : ordinaryTitle ?? routeValue.title ?? defaultsValue.title;
  const selectedDescription = precedence === "managed"
    ? managedDescription ?? ordinaryDesc
    : precedence === "page"
      ? ordinaryDesc ?? routeValue.description ?? defaultsValue.description
      : ordinaryDesc ?? routeValue.description ?? defaultsValue.description;
  const values: SeoProps = { ...defaultsValue, ...routeValue };
  if (selectedTitle === undefined || precedence === "page" && ordinaryTitle !== undefined) delete values.title;
  else values.title = selectedTitle;
  if (selectedDescription === undefined || precedence === "page" && ordinaryDesc !== undefined) delete values.description;
  else values.description = selectedDescription;
  if (defaultsValue.themeColor || routeValue.themeColor) {
    const toSlots = (value: SeoProps["themeColor"]) => typeof value === "string" ? { default: value } : value ?? {};
    values.themeColor = { ...toSlots(defaultsValue.themeColor), ...toSlots(routeValue.themeColor) };
  }
  if (defaultsValue.alternates || routeValue.alternates) {
    const merged = new Map<string, { hreflang: string; href: string }>();
    for (const alt of [...(defaultsValue.alternates ?? []), ...(routeValue.alternates ?? [])]) {
      const key = canonicalLanguage(alt.hreflang);
      if (key === undefined) continue;
      merged.set(key, alt);
    }
    values.alternates = [...merged.values()];
  }
  if (routeValue.image !== undefined && routeValue.image !== defaultsValue.image && routeValue.imageMetadata === undefined) delete values.imageMetadata;
  const managedTitleWins = precedence === "managed" && managedTitle !== undefined;
  const managedDescriptionWins = precedence === "managed" && managedDescription !== undefined;
  const titleStateForOG = !managedTitleWins && ordinaryTitle !== undefined ? ordinaryTitleState : undefined;
  const descriptionStateForOG = !managedDescriptionWins && ordinaryDesc !== undefined ? ordinaryDescriptionState : undefined;

  const managed: DOM[] = [];
  if (values.canonical) managed.push(new DOM("link", { rel: "canonical", href: values.canonical }, []));
  if (values.canonical) managed.push(meta("og:url", values.canonical));
  if (values.image) {
    managed.push(meta("og:image", values.image));
    managed.push(meta("twitter:image", values.image));
    managed.push(meta("twitter:card", "summary_large_image"));
    const details = values.imageMetadata;
    if (details?.width !== undefined) managed.push(meta("og:image:width", String(details.width)));
    if (details?.height !== undefined) managed.push(meta("og:image:height", String(details.height)));
    if (details?.type !== undefined) managed.push(meta("og:image:type", details.type));
    if (details?.alt !== undefined) managed.push(meta("og:image:alt", details.alt));
  }
  if (values.type) managed.push(meta("og:type", values.type));
  if (values.locale) managed.push(meta("og:locale", values.locale));
  if (values.twitterSite) managed.push(meta("twitter:site", values.twitterSite));
  if (values.twitterCreator) managed.push(meta("twitter:creator", values.twitterCreator));
  if (values.themeColor) {
    const slots = typeof values.themeColor === "string" ? { default: values.themeColor } : values.themeColor;
    if (slots.default) managed.push(new DOM("meta", { name: "theme-color", content: slots.default }, []));
    if (slots.light) managed.push(new DOM("meta", { name: "theme-color", media: "(prefers-color-scheme: light)", content: slots.light }, []));
    if (slots.dark) managed.push(new DOM("meta", { name: "theme-color", media: "(prefers-color-scheme: dark)", content: slots.dark }, []));
  }
  for (const alt of values.alternates ?? []) managed.push(new DOM("link", { rel: "alternate", hreflang: alt.hreflang, href: alt.href }, []));
  if (values.title) managed.push(titleStateForOG ? new DOM("meta", { property: "og:title", content: titleStateForOG }, []) : meta("og:title", values.title));
  if (values.description) managed.push(descriptionStateForOG ? new DOM("meta", { property: "og:description", content: descriptionStateForOG }, []) : meta("og:description", values.description));
  if (values.index === false) managed.push(meta("robots", "noindex"));
  else if (values.index === true) managed.push(meta("robots", "index,follow"));

  const outputElements = [
    ...defaultElements.flatMap(element => stripManaged(
      element,
      values,
      routeOrdinaryTitle || managedTitleWins,
      routeOrdinaryDescription || managedDescriptionWins,
      !routeOrdinaryTitle && defaultOrdinaryTitle && !managedTitleWins,
      !routeOrdinaryDescription && defaultOrdinaryDescription && !managedDescriptionWins,
    )),
    ...routeElements.flatMap(element => stripManaged(element, values, managedTitleWins, managedDescriptionWins, !managedTitleWins && routeOrdinaryTitle, !managedDescriptionWins && routeOrdinaryDescription)),
    ...managed,
  ];
  const ordinaryDOMTitleWins = (routeOrdinaryTitle || defaultOrdinaryTitle) && !managedTitleWins;
  const ordinaryDOMDescriptionWins = (routeOrdinaryDescription || defaultOrdinaryDescription) && !managedDescriptionWins;
  const title = ordinaryDOMTitleWins
    ? undefined
    : managedTitleWins
      ? values.title
    : config.seoTitleOrigin === "page"
      ? config.title
    : routeValue.title ?? config.title ?? values.title;
  const description = ordinaryDOMDescriptionWins
    ? undefined
    : managedDescriptionWins
      ? values.description
    : config.seoDescriptionOrigin === "page"
      ? config.description
    : routeValue.description ?? config.description ?? values.description;
  const ordinaryMeta = asArray(config.meta).filter(item => !managedMetaKeyFor(item.name ?? item.property, values, item.media));
  const ordinaryLinks = asArray(config.link).filter(item => !managedLinkKeyFor(item.rel, item.hreflang, values));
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
  if (attrs["data-index"] !== undefined && typeof attrs["data-index"] !== "boolean") throw new TypeError("Seo index must be a boolean.");
  for (const key of ["title", "description", "canonical", "image", "precedence", "type", "locale", "twitterSite", "twitterCreator"] as const) {
    const value = attrs[`data-${key}`];
    if (value !== undefined && typeof value !== "string") throw new TypeError(`Seo ${key} must be a string.`);
  }
  const result: SeoProps = {
    ...(typeof attrs["data-title"] === "string" ? { title: attrs["data-title"] as string } : {}),
    ...(typeof attrs["data-description"] === "string" ? { description: attrs["data-description"] as string } : {}),
    ...(typeof attrs["data-canonical"] === "string" ? { canonical: attrs["data-canonical"] as string } : {}),
    ...(typeof attrs["data-image"] === "string" ? { image: attrs["data-image"] as string } : {}),
    ...(typeof attrs["data-index"] === "boolean" ? { index: attrs["data-index"] as boolean } : {}),
    ...(typeof attrs["data-precedence"] === "string" ? { precedence: attrs["data-precedence"] as "page" | "managed" | "mirror" } : {}),
  };
  for (const field of ["imageMetadata", "themeColor", "alternates"] as const) {
    const raw = attrs[`data-${field}`];
    if (raw !== undefined) {
      if (typeof raw !== "string") throw new TypeError(`Seo ${field} must contain serialized JSON.`);
      try { (result as Record<string, unknown>)[field] = JSON.parse(raw); }
      catch { throw new TypeError(`Seo ${field} must contain valid serialized data.`); }
    }
  }
  for (const field of ["type", "locale", "twitterSite", "twitterCreator"] as const) if (typeof attrs[`data-${field}`] === "string") result[field] = attrs[`data-${field}`] as string;
  validateSeoProps(result);
  return result;
}

function validateSeoProps(props: SeoProps) {
  for (const field of ["title", "description"] as const) {
    if (props[field] !== undefined && typeof props[field] !== "string") throw new TypeError(`Seo ${field} must be a string.`);
    if (props[field] === "") throw new TypeError(`Seo ${field} must not be empty.`);
  }
  if (props.index !== undefined && typeof props.index !== "boolean") throw new TypeError("Seo index must be a boolean.");
  if (props.precedence !== undefined && !["page", "managed", "mirror"].includes(props.precedence)) throw new TypeError("Seo precedence must be page, managed, or mirror.");
  for (const field of ["canonical", "image"] as const) {
    const value = props[field];
    if (value === undefined) continue;
    validateUrl(field, value);
  }
  const md = props.imageMetadata;
  if (md !== undefined) {
    if (!md || typeof md !== "object") throw new TypeError("Seo imageMetadata must be an object.");
    for (const field of ["width", "height"] as const) if (md[field] !== undefined && (typeof md[field] !== "number" || !Number.isSafeInteger(md[field]) || md[field]! <= 0)) throw new TypeError(`Seo imageMetadata.${field} must be a positive safe integer.`);
    if (md.type !== undefined && (typeof md.type !== "string" || !/^image\/[^\s/;]+$/.test(md.type))) throw new TypeError("Seo imageMetadata.type must be an image/* media type without parameters.");
    if (md.alt !== undefined && (typeof md.alt !== "string" || !md.alt.trim())) throw new TypeError("Seo imageMetadata.alt must not be empty.");
  }
  if (props.type !== undefined && (typeof props.type !== "string" || !/^[^\s]+$/.test(props.type))) throw new TypeError("Seo type must be a nonempty token.");
  if (props.locale !== undefined && (typeof props.locale !== "string" || !/^[a-z]{2,3}_(?:[A-Z]{2}|[0-9]{3})$/.test(props.locale))) throw new TypeError("Seo locale must be a language and territory such as en_US.");
  if (props.twitterSite !== undefined && (typeof props.twitterSite !== "string" || !/^@[A-Za-z0-9_]+$/.test(props.twitterSite))) throw new TypeError("Seo twitterSite must be an @handle.");
  if (props.twitterCreator !== undefined && (typeof props.twitterCreator !== "string" || !/^@[A-Za-z0-9_]+$/.test(props.twitterCreator))) throw new TypeError("Seo twitterCreator must be an @handle.");
  if (props.themeColor !== undefined) {
    const colors = typeof props.themeColor === "string" ? [props.themeColor] : props.themeColor && typeof props.themeColor === "object" ? Object.values(props.themeColor) : [];
    if (!colors.length || colors.some(color => color !== undefined && (typeof color !== "string" || !/^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i.test(color)))) throw new TypeError("Seo themeColor must use 3, 4, 6, or 8 digit hex colors.");
  }
  if (props.alternates !== undefined) {
    if (!Array.isArray(props.alternates)) throw new TypeError("Seo alternates must be an array.");
    const seen = new Set<string>();
    for (const item of props.alternates) {
      if (!item || typeof item !== "object" || typeof item.hreflang !== "string" || typeof item.href !== "string") throw new TypeError("Seo alternates entries must contain hreflang and href strings.");
      let lang: string;
      try { lang = item.hreflang.toLowerCase() === "x-default" ? "x-default" : Intl.getCanonicalLocales(item.hreflang)[0]!.toLowerCase(); } catch { throw new TypeError("Seo alternates.hreflang must be a valid language tag or x-default."); }
      if (seen.has(lang)) throw new TypeError(`Seo alternates contains duplicate language ${item.hreflang}.`);
      seen.add(lang);
      validateUrl("alternates.href", item.href);
    }
  }
}

function validateUrl(field: string, value: string) {
  if (typeof value !== "string") throw new TypeError(`Seo ${field} must be an absolute HTTP(S) URL.`);
  let url: URL; try { url = new URL(value); } catch { throw new TypeError(`Seo ${field} must be an absolute HTTP(S) URL.`); }
  if (!/^https?:$/.test(url.protocol) || url.username || url.password) throw new TypeError(`Seo ${field} must be an absolute HTTP(S) URL without credentials.`);
}

function ordinaryText(elements: DOM[], tag: string): string | undefined {
  for (const element of elements) {
    if (element.tag.toLowerCase() === tag) {
      const text = element.ctx.map(value => typeof value === "string" || typeof value === "number" ? value : isStateful(value) ? value.value : "").join("");
      if (text) return text;
    }
    for (const child of element.ctx) if (child instanceof DOM) { const text = ordinaryText([child], tag); if (text) return text; }
  }
  return undefined;
}

function ordinaryState(elements: DOM[], kind: "title" | "description"): IStateful<unknown> | undefined {
  for (const element of elements) {
    if (kind === "title" && element.tag.toLowerCase() === "title") {
      const source = element.ctx.find(isStateful);
      if (source) return source;
    }
    if (kind === "description" && element.tag.toLowerCase() === "meta") {
      const attrs = element.attr as Record<string, unknown>;
      if (String(attrs.name ?? "").toLowerCase() === "description" && isStateful(attrs.content)) return attrs.content;
    }
    for (const child of element.ctx) if (child instanceof DOM) {
      const source = ordinaryState([child], kind);
      if (source) return source;
    }
  }
  return undefined;
}

function isStateful(value: unknown): value is IStateful<unknown> {
  return typeof value === "object" && value !== null && "value" in value && typeof (value as { value?: unknown }).value === "string" && typeof (value as { addEventListener?: unknown }).addEventListener === "function";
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
    if (element.tag.toLowerCase() === "meta" && String(attrs.name ?? "").toLowerCase() === "description") {
      if (typeof attrs.content === "string") return attrs.content;
      if (isStateful(attrs.content)) return attrs.content.value as string;
    }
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
  if (element.tag.toLowerCase() === "meta") {
    if (managedMetaKeyFor(attrs.name ?? attrs.property, values)) return true;
    const key = String(attrs.property ?? attrs.name ?? "").toLowerCase();
    if (["og:image:width", "og:image:height", "og:image:type", "og:image:alt", "twitter:image"].includes(key)) return values.image !== undefined;
    if (key === "og:type") return values.type !== undefined;
    if (key === "og:locale") return values.locale !== undefined;
    if (key === "twitter:site") return values.twitterSite !== undefined;
    if (key === "twitter:creator") return values.twitterCreator !== undefined;
    if (key === "theme-color") return themeColorSlot(values.themeColor, attrs.media) !== undefined;
  }
  if (element.tag.toLowerCase() === "link") {
    const rel = String(attrs.rel).toLowerCase();
    if (values.canonical !== undefined && rel === "canonical") return true;
    if (managedLinkKeyFor(rel, attrs.hreflang, values)) return true;
  }
  return false;
}

function managedMetaKeyFor(value: unknown, seo: SeoProps, media?: unknown) {
  const key = String(value).toLowerCase();
  if (key === "description" || key === "og:description") return seo.description !== undefined;
  if (key === "robots") return seo.index !== undefined;
  if (key === "og:url") return seo.canonical !== undefined;
  if (key === "og:image" || key === "twitter:image" || key === "twitter:card") return seo.image !== undefined;
  if (["og:image:width", "og:image:height", "og:image:type", "og:image:alt"].includes(key)) return seo.image !== undefined;
  if (key === "og:title") return seo.title !== undefined;
  if (key === "og:type") return seo.type !== undefined;
  if (key === "og:locale") return seo.locale !== undefined;
  if (key === "twitter:site") return seo.twitterSite !== undefined;
  if (key === "twitter:creator") return seo.twitterCreator !== undefined;
  if (key === "theme-color") return themeColorSlot(seo.themeColor, media) !== undefined;
  return false;
}

function themeColorSlot(value: SeoProps["themeColor"], media: unknown): string | undefined {
  if (value === undefined) return undefined;
  const slots = typeof value === "string" ? { default: value } : value;
  const key = media === undefined || media === "" ? "default" : String(media).toLowerCase().includes("light") ? "light" : String(media).toLowerCase().includes("dark") ? "dark" : undefined;
  return key ? slots[key] : undefined;
}

function managedLinkKeyFor(rel: unknown, hreflang: unknown, seo: SeoProps) {
  const normalizedRel = String(rel ?? "").toLowerCase();
  if (seo.canonical !== undefined && normalizedRel === "canonical") return true;
  if (seo.alternates === undefined || normalizedRel !== "alternate" || typeof hreflang !== "string") return false;
  const key = canonicalLanguage(hreflang);
  return key !== undefined && seo.alternates.some(item => canonicalLanguage(item.hreflang) === key);
}

function canonicalLanguage(value: string): string | undefined {
  if (value.toLowerCase() === "x-default") return "x-default";
  try { return Intl.getCanonicalLocales(value)[0]?.toLowerCase(); }
  catch { return undefined; }
}

function asArray<T>(value: T | T[] | undefined): T[] {
  return value === undefined ? [] : Array.isArray(value) ? value : [value];
}

function isPromise(value: unknown): value is Promise<unknown> {
  return typeof value === "object" && value !== null && "then" in value && typeof value.then === "function";
}
