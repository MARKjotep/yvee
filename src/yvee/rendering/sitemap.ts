import type { RouteEntry } from "../routing/routes";

/** A concrete, explicitly public page URL and its known content modification time. */
export interface SitemapEntry {
  pathname: string;
  lastmod?: Date | string;
  index?: boolean;
}

/** Inputs for the pure XML sitemap renderer. */
export interface SitemapOptions {
  /** Site origin, for example `https://example.test`. */
  origin: string;
  /** Registered routes returned by `app.listRoutes("page")`. */
  routes: readonly RouteEntry[];
  /** Explicit allowlist of concrete public pathnames. */
  entries: readonly SitemapEntry[];
  /** Known content or deployment modification time used when an entry omits one. */
  lastmod?: Date | string;
}

const MAX_URLS = 50_000;
const MAX_BYTES = 52_428_800;
const MAX_LOC_LENGTH = 2_048;
const SITEMAP_NAMESPACE = "http://www.sitemaps.org/schemas/sitemap/0.9";

function parseOrigin(value: string): URL {
  if (typeof value !== "string" || value !== value.trim() || !/^https?:\/\/[^/?#\\]+\/?$/i.test(value)) {
    throw new TypeError("Sitemap origin must be an absolute HTTP(S) origin.");
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new TypeError("Sitemap origin must be an absolute HTTP(S) origin.");
  }
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username || url.password || url.pathname !== "/" || url.search || url.hash
  ) {
    throw new TypeError("Sitemap origin must be an HTTP(S) origin without credentials, path, query, or fragment.");
  }
  return url;
}

function normalizeLastmod(value: Date | string | undefined, label: string): string | undefined {
  if (value === undefined) return undefined;
  if (value instanceof Date) {
    if (!Number.isFinite(value.getTime())) throw new TypeError(`${label} must be a valid Date or YYYY-MM-DD date.`);
    return value.toISOString();
  }
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new TypeError(`${label} must be a valid Date or YYYY-MM-DD date.`);
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new TypeError(`${label} must be a valid calendar date in YYYY-MM-DD format.`);
  }
  return value;
}

function validatePathname(pathname: string, origin: URL): string {
  if (
    typeof pathname !== "string" || !pathname.startsWith("/") || pathname.startsWith("//") ||
    /[?#\\\s\x00-\x1f\x7f]/.test(pathname)
  ) {
    throw new TypeError(`Invalid sitemap pathname: ${String(pathname)}.`);
  }

  for (const segment of pathname.split("/")) {
    if (/^:[A-Za-z0-9_]+$/.test(segment)) {
      throw new TypeError(`Sitemap pathname must be concrete, not a route template: ${pathname}.`);
    }
  }

  let decodedPathname = pathname;
  for (let depth = 0; depth < 9; depth++) {
    if (decodedPathname.split(/[\\/]/).some((segment) => segment === "." || segment === "..")) {
      throw new TypeError(`Dot-segment traversal is not allowed in sitemap pathname: ${pathname}.`);
    }
    const nestedTraversalEncoding = /%(?:25)*(?:2e|2f|5c)/i.test(decodedPathname);
    if (depth > 0 && !nestedTraversalEncoding) break;
    try {
      const next = decodeURIComponent(decodedPathname);
      if (next === decodedPathname) break;
      decodedPathname = next;
    } catch {
      throw new TypeError(`Malformed percent escape in sitemap pathname: ${pathname}.`);
    }
    if (depth === 8 && /%(?:25)*(?:2e|2f|5c)/i.test(decodedPathname)) {
      throw new TypeError(`Excessively nested path encoding is not allowed in sitemap pathname: ${pathname}.`);
    }
  }
  if (decodedPathname.split(/[\\/]/).some((segment) => segment === "." || segment === "..")) {
    throw new TypeError(`Dot-segment traversal is not allowed in sitemap pathname: ${pathname}.`);
  }

  let url: URL;
  try {
    url = new URL(pathname, origin);
  } catch {
    throw new TypeError(`Invalid sitemap pathname: ${pathname}.`);
  }
  if (url.origin !== origin.origin) {
    throw new TypeError(`Sitemap pathname must remain on origin ${origin.origin}.`);
  }
  return url.pathname;
}

function escapeXml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&apos;",
  })[character]!);
}

/** Render deterministic XML for explicitly listed concrete, registered page paths. */
export function renderSitemap(options: SitemapOptions): string {
  const origin = parseOrigin(options.origin);
  const fallback = normalizeLastmod(options.lastmod, "Sitemap lastmod");
  const routes = options.routes
    .filter((route) => route.transport === "page")
    .map(({ expression }) => new RegExp(expression.source, expression.flags.replace(/[gy]/g, "")));
  const urls = new Map<string, string | undefined>();

  for (const entry of options.entries) {
    if (!entry || typeof entry !== "object") throw new TypeError("Sitemap entries must be objects.");
    if (entry.index === false) continue;
    const pathname = validatePathname(entry.pathname, origin);
    if (!routes.some((expression) => expression.test(pathname))) {
      throw new TypeError(`Sitemap pathname does not match a registered page route: ${pathname}.`);
    }

    const lastmod = normalizeLastmod(entry.lastmod, `Sitemap entry lastmod for ${pathname}`) ?? fallback;
    const loc = new URL(pathname, origin).href;
    if (loc.length >= MAX_LOC_LENGTH) {
      throw new RangeError(`Sitemap URL exceeds the ${MAX_LOC_LENGTH - 1} character protocol limit: ${pathname}.`);
    }
    if (urls.has(loc)) {
      if (urls.get(loc) !== lastmod) {
        throw new TypeError(`Conflicting lastmod values for duplicate sitemap URL: ${loc}.`);
      }
      continue;
    }
    urls.set(loc, lastmod);
    if (urls.size > MAX_URLS) {
      throw new RangeError(`A sitemap file cannot contain more than ${MAX_URLS} URLs.`);
    }
  }

  const records = [...urls].sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0);
  const body = records.map(([loc, lastmod]) =>
    `  <url><loc>${escapeXml(loc)}</loc>${lastmod === undefined ? "" : `<lastmod>${lastmod}</lastmod>`}</url>`,
  ).join("\n");
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="${SITEMAP_NAMESPACE}">${body ? `\n${body}\n` : ""}</urlset>`;
  if (new TextEncoder().encode(xml).byteLength > MAX_BYTES) {
    throw new RangeError(`A sitemap file cannot exceed ${MAX_BYTES} UTF-8 bytes when uncompressed.`);
  }
  return xml;
}
