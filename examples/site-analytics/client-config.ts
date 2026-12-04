function normalizeBasePath(value: string | undefined): string {
  if (!value || value === "/") return "/";
  const segments = value.split("/").filter(Boolean);
  if (segments.some(segment => segment === "." || segment === "..")) {
    throw new Error(`Invalid YVEE_ANALYTICS_BASE_PATH: ${value}`);
  }
  return `/${segments.join("/")}`;
}

export const basePath = normalizeBasePath(process.env.YVEE_ANALYTICS_BASE_PATH);
export const enabled = process.env.YVEE_ANALYTICS_ENABLED === "true" || process.env.YVEE_ANALYTICS_ENABLED === "1";
export const underBase = (path: string): string =>
  basePath === "/" ? path : `${basePath}${path.startsWith("/") ? path : `/${path}`}`;
export const clientPath = underBase("/client");
