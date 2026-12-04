import { makeRenderer, type FixtureState } from "./renderer-fixtures";

export async function startRendererAbortServer(base: "/" | "/journal", state: FixtureState, mode: "rossa" | "bun-control") {
  const { render, host } = makeRenderer(base, state);
  const prefix = base === "/" ? "" : base;
  const handler = async (request: Request) => {
    const url = new URL(request.url);
    request.signal.addEventListener("abort", () => state.hostAborts?.push(url.searchParams.get("id") ?? "none"), { once: true });
    const { html, status } = await render.withStatus({ url: request.url, signal: request.signal });
    return new Response(html, {
      status,
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
    });
  };

  // The Bun control uses the same renderer and Request.signal lifecycle but skips Rossa dispatch.
  const server = mode === "rossa"
    ? await host.start({ hostname: "127.0.0.1", port: 0 })
    : Bun.serve({
        hostname: "127.0.0.1",
        port: 0,
        fetch: (request) => request.url.includes(`${prefix}/handoff/`) ? handler(request) : new Response("not found", { status: 404 }),
      });

  return {
    origin: `http://127.0.0.1:${server.port}`,
    url(path: string, id: string) {
      return `${this.origin}${prefix}/handoff/${path}?id=${encodeURIComponent(id)}&visitor=Live`;
    },
    async close() {
      await server.stop(true);
    },
  };
}
