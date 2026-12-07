/** Restrict worker clients to a page, including when the server provides a Worker global. */
export function requireWorkerWindow(): Window {
  if (typeof window === "undefined" || typeof window.Worker !== "function") {
    throw new Error("Yvee worker calls require a browser window with Web Worker support.");
  }
  return window;
}
