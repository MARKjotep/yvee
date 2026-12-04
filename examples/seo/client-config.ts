function normalizeBasePath(value: string | undefined): string {
  if (!value || value === "/") return "/";
  const segments = value.split("/").filter(Boolean);
  if (segments.some(segment => segment === "." || segment === "..")) {
    throw new Error(`Invalid YVEE_SEO_BASE_PATH: ${value}`);
  }
  return `/${segments.join("/")}`;
}

export const basePath = normalizeBasePath(process.env.YVEE_SEO_BASE_PATH);
const configuredPublicOrigin = process.env.YVEE_PUBLIC_ORIGIN;
if (!configuredPublicOrigin) {
  throw new Error("Set YVEE_PUBLIC_ORIGIN to the public HTTPS origin for this site.");
}
const parsedPublicOrigin = new URL(configuredPublicOrigin);
if (parsedPublicOrigin.protocol !== "https:" || parsedPublicOrigin.username || parsedPublicOrigin.password || parsedPublicOrigin.pathname !== "/" || parsedPublicOrigin.search || parsedPublicOrigin.hash) {
  throw new Error("YVEE_PUBLIC_ORIGIN must be an HTTPS origin without credentials, path, query, or fragment.");
}

/** App-owned public authority used for canonical and Open Graph URLs. */
export const publicOrigin = parsedPublicOrigin.origin;
export const underBase = (path: string): string =>
  basePath === "/" ? path : `${basePath}${path.startsWith("/") ? path : `/${path}`}`;

export const clientPath = underBase("/client");
