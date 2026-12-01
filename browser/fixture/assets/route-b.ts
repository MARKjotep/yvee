import "./shared.css";
import "./route-b.css";
export const route = "b";
export async function load() { return import("./lazy-b"); }
