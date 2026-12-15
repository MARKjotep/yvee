import { DOM } from "@/dom/render/node.dom";

export type HeadConfig = {
  /** Document language default. Page instances may override it with `Page.lang`. */
  lang?: string | undefined;
  base?: Record<string, string | boolean>[];
  title?: string;
  style?: string;
  description?: string;
  meta?: Record<string, string | boolean>[];
  link?: Record<string, string | boolean>[];
  script?: (Record<string, string | boolean> & { body?: string })[];
  css?: string | string[];
  /** With an outgoing view, retain it if an applicable required stylesheet fails. Default: continue. */
  stylesheetFailure?: "continue" | "retain";
  js?: string | string[];
  /** DOM-rendered head elements, useful for reactive text and attributes. */
  elements?: DOM[];
  /** @experimental Managed SEO metadata. Prefer {@link Seo}. */
  seo?: DOM | DOM[];
  /** @internal Tracks which head layer explicitly supplied title text. */
  seoTitleOrigin?: "defaults" | "page";
  /** @internal Tracks which head layer explicitly supplied description text. */
  seoDescriptionOrigin?: "defaults" | "page";
  /** @internal Number of SEO contributions belonging to the defaults layer. */
  seoDefaultCount?: number;
  /** @internal Number of ordinary DOM elements belonging to the defaults layer. */
  seoDefaultElementCount?: number;
};

export type HeadResult = HeadConfig | DOM | string | void;

export function asArray<T>(value: T | T[] | undefined): T[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

export function combineHead(defaults: HeadConfig, page: HeadConfig): HeadConfig {
  const defaultSeoCount = asArray(defaults.seo).length;
  const defaultElementCount = asArray(defaults.elements).length;
  const links = [...asArray(defaults.link), ...asArray(page.link)];
  const canonical = links.findLastIndex(link =>
    typeof link.rel === "string" && link.rel.trim().toLowerCase() === "canonical"
  );
  return {
    ...defaults,
    ...page,
    // Document language comes from the app default and Page.lang, not from
    // metadata callbacks which also use HeadConfig.
    lang: defaults.lang,
    base: [...asArray(defaults.base), ...asArray(page.base)],
    meta: [...asArray(defaults.meta), ...asArray(page.meta)],
    link: links.filter((link, index) =>
      typeof link.rel !== "string" || link.rel.trim().toLowerCase() !== "canonical" || index === canonical
    ),
    script: [...asArray(defaults.script), ...asArray(page.script)],
    css: [...asArray(defaults.css), ...asArray(page.css)],
    js: [...asArray(defaults.js), ...asArray(page.js)],
    elements: [...asArray(defaults.elements), ...asArray(page.elements)],
    seo: [...asArray(defaults.seo), ...asArray(page.seo)],
    seoDefaultCount: defaultSeoCount,
    seoDefaultElementCount: defaultElementCount,
    ...(page.title !== undefined
      ? { seoTitleOrigin: "page" as const }
      : defaults.seoTitleOrigin === undefined ? {} : { seoTitleOrigin: defaults.seoTitleOrigin }),
    ...(page.description !== undefined
      ? { seoDescriptionOrigin: "page" as const }
      : defaults.seoDescriptionOrigin === undefined ? {} : { seoDescriptionOrigin: defaults.seoDescriptionOrigin }),
  };
}

export function normalizeHeadValue(value: HeadResult): HeadConfig {
  if (value instanceof DOM) return { elements: [value] };
  if (typeof value === "string") return { style: value };
  return value ?? {};
}

export class HeadDefaults {
  readonly values: HeadConfig = {};

  head(value: HeadResult) {
    const config = normalizeHeadValue(value);
    if (config.lang !== undefined) this.values.lang = config.lang;
    if (config.stylesheetFailure !== undefined) this.values.stylesheetFailure = config.stylesheetFailure;
    if (config.title !== undefined) {
      this.values.title = config.title;
      this.values.seoTitleOrigin = "defaults";
    }

    const style = [this.values.style, config.style].filter(Boolean).join("\n");
    if (style) this.values.style = style;
    if (config.description !== undefined) {
      this.values.description = config.description;
      this.values.seoDescriptionOrigin = "defaults";
    }

    for (const field of ["base", "meta", "link", "script", "css", "js", "elements", "seo"] as const) {
      const incoming = config[field];
      if (incoming === undefined) continue;

      const previous = this.values[field];
      const existing = previous === undefined
        ? []
        : Array.isArray(previous)
          ? previous
          : [previous];
      const additions = Array.isArray(incoming) ? incoming : [incoming];

      (this.values as Record<string, unknown>)[field] = [...existing, ...additions];
    }
  }
}

