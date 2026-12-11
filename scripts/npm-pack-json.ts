/** npm 11 emits an array; npm 12 emits a map keyed by package name. */
export function parseNpmPack<T>(json: string): [T] {
  const parsed: unknown = JSON.parse(json);
  if (!parsed || typeof parsed !== "object") throw new Error("Invalid npm pack response");
  const entries = Array.isArray(parsed) ? parsed : Object.values(parsed);
  if (entries.length !== 1 || !entries[0] || typeof entries[0] !== "object") {
    throw new Error("Expected a single package record from npm pack");
  }
  return [entries[0] as T];
}
