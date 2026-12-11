// Load only the explicitly installed compatibility fixture, not a root dependency.
const entry = new URL("./node_modules/@xyrah/oven/dist/index.js", import.meta.url);
if (!(await Bun.file(entry).exists())) {
  throw new Error("Optional Oven fixture is not installed. Run bun install --frozen-lockfile in test/compat/oven.");
}
export const { Oven } = await import(entry.href);
