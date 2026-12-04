import "./shared.css";
import "./route-a.css";
export const route = "a";
export async function load() { return import("./lazy-a"); }
