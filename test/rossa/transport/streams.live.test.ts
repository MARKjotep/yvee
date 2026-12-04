import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { createFullStackHost } from "../full-stack/full-stack-host";
import { fetchWithTimeout } from "../harness/live-server";

const enabled = process.env.YVEE_ROSSA_LIVE === "1";
const streamHeaders = { accept: "text/event-stream", "accept-encoding": "br, gzip" };

for (const base of ["/", "/journal"]) {
  describe.skipIf(!enabled)(`Rossa EVENT responses at ${base}`, () => {
    const { host, lifecycle } = createFullStackHost(base);
    let server: Awaited<ReturnType<typeof host.start>>;

    beforeAll(async () => { server = await host.start({ hostname: "127.0.0.1", port: 0 }); });
    afterAll(async () => { await server?.stop(true); });

    function endpoint(kind: string) {
      const prefix = base === "/" ? "" : base;
      return new URL(`${prefix}/events/${kind}`, server.url);
    }

    it("selects EVENT via Accept and keeps normal GET, HEAD and OPTIONS distinct", async () => {
      for (const accept of ["*/*", "text/event-stream;q=0, text/plain"]) {
        const response = await fetchWithTimeout(endpoint("generator"), { headers: { accept } });
        expect(response.status).toBe(200);
        expect(await response.text()).toBe("ordinary GET");
      }

      const head = await fetchWithTimeout(endpoint("generator"), { method: "HEAD", headers: streamHeaders });
      expect(head.status).toBe(200);
      expect(head.headers.get("x-fixture")).toBe("ordinary");
      expect(await head.text()).toBe("");

      const options = await fetchWithTimeout(endpoint("generator"), { method: "OPTIONS", headers: streamHeaders });
      expect(options.status).toBe(204);
      expect(options.headers.get("allow")?.split(", ").sort()).toEqual(["GET", "HEAD", "OPTIONS"]);
    });

    it("frames generator data and omits content encoding even when compression is requested", async () => {
      const response = await fetchWithTimeout(endpoint("generator"), { headers: streamHeaders });
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("text/event-stream");
      expect(response.headers.get("cache-control")).toBe("no-cache");
      expect(response.headers.get("content-encoding")).toBeNull();
      expect(await response.text()).toBe('data: {"sequence":1}\n\ndata: complete\n\n');
    });

    it("passes interval state forward and emits ids, event names and retry metadata before closing", async () => {
      const response = await fetchWithTimeout(endpoint("interval"), { headers: streamHeaders });
      expect(response.status).toBe(200);
      expect(await response.text()).toBe(
        'retry: 2000\nid: 1\nevent: tick\ndata: {"sequence":1}\n\n' +
        'retry: 2000\nid: 2\nevent: tick\ndata: {"sequence":2}\n\n',
      );
    }, 7_000);

    it("uses Last-Event-ID to resume a manual stream and cleans up on cancellation", async () => {
      const start = await fetchWithTimeout(endpoint("reconnect"), { headers: streamHeaders });
      expect(await start.text()).toBe("retry: 20\nid: 1\nevent: update\ndata: initial\n\n");

      const completed = lifecycle.streamCancels;
      const signal = new AbortController();
      try {
        const resumed = await fetchWithTimeout(endpoint("reconnect"), {
          headers: { ...streamHeaders, "last-event-id": "1" },
          signal: signal.signal,
        });
        expect(resumed.status).toBe(200);
        const reader = resumed.body!.getReader();
        const expected = "id: 2\nevent: update\ndata: resumed\n\n";
        const decoder = new TextDecoder();
        let frame = "";
        while (frame.length < expected.length) {
          const chunk = await reader.read();
          if (chunk.done) break;
          frame += decoder.decode(chunk.value, { stream: true });
        }
        expect(frame).toBe(expected);
        await reader.cancel();
        const deadline = Date.now() + 2_000;
        while (lifecycle.streamCancels === completed && Date.now() < deadline) await Bun.sleep(20);
        expect(lifecycle.streamCancels).toBe(completed + 1);
      } finally {
        signal.abort();
      }
    }, 8_000);
  });
}
