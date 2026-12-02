/** Client asset directory or explicit entry file URL; directories use index.js. */
function normalizeBasePath(value: string | undefined): string {
  if (!value || value === "/") return "/";
  const segments = value.split("/").filter(Boolean);
  if (!segments.length || segments.some(segment => segment === "." || segment === "..")) {
    throw new Error(`Invalid YVEE_BUN_BASE_PATH: ${value}`);
  }
  return `/${segments.join("/")}`;
}

export const basePath = normalizeBasePath(process.env.YVEE_BUN_BASE_PATH);
export const underBase = (path: string): string =>
  basePath === "/" ? path : `${basePath}${path.startsWith("/") ? path : `/${path}`}`;

export const client = underBase("/client");

const normalizedClient = client.startsWith("/") ? client : `/${client}`;

/** Browser URL for the entry module selected by `client`. */
export const clientEntry = /\.js(?:[?#]|$)/i.test(normalizedClient)
  ? normalizedClient
  : `${normalizedClient.replace(/\/+$/, "")}/index.js`;

/** URL directory that receives the entry module and its split chunks. */
export const clientDirectory = clientEntry.slice(
  1,
  clientEntry.lastIndexOf("/"),
);

/** Entry filename without its `.js` extension, used by the Bun builder. */
export const clientName = clientEntry
  .slice(clientEntry.lastIndexOf("/") + 1)
  .replace(/\.js(?:[?#].*)?$/i, "");
