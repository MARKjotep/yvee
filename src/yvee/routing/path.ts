export interface YveeURL {
  path: string;
  search: string;
  hash: string;
  params: URLSearchParams;
}

export const normalizePath = (input: string): string => {
  const raw = input.split(/[?#]/, 1)[0] || "/";
  const absolute = raw.startsWith("/") ? raw : `/${raw}`;
  const compact = absolute.replace(/\/{2,}/g, "/");

  return compact.length > 1 ? compact.replace(/\/+$/, "") : "/";
};

/** Decode a URL fragment safely; malformed percent escapes have no target. */
export const decodeHash = (hash: string): string | undefined => {
  try { return decodeURIComponent(hash.startsWith("#") ? hash.slice(1) : hash); }
  catch { return undefined; }
};

export const toURL = (input: string | URL): YveeURL => {
  const base = typeof window === "undefined" ? "http://localhost" : window.location.href;
  const url = input instanceof URL ? input : new URL(input, base);

  return {
    path: url.pathname.startsWith("/") ? url.pathname : `/${url.pathname}`,
    search: url.search,
    hash: url.hash,
    params: url.searchParams,
  };
};

/** Build a URL from already parsed pieces without treating a `//path` pathname as a host. */
export const fromURLParts = (path: string, search = "", hash = ""): YveeURL => {
  const base = typeof window === "undefined" ? "http://localhost" : window.location.href;
  const url = new URL(base);
  url.pathname = path.startsWith("/") ? path : `/${path}`;
  url.search = search;
  url.hash = hash;
  return { path: url.pathname, search: url.search, hash: url.hash, params: url.searchParams };
};

export const urlKey = (url: YveeURL): string =>
  `${url.path}${url.search}${url.hash}`;
