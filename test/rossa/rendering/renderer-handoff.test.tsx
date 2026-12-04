import { describe, expect, it } from "bun:test";
import { makeRenderer, type FixtureState } from "./renderer-fixtures";

function state(): FixtureState {
  return { disposed: [], fetches: [] };
}

for (const base of ["/", "/journal"] as const) {
  describe(`Yvee renderer handoff through Rossa at ${base}`, () => {
    const prefix = base === "/" ? "" : base;
    const fixture = state();
    const { render, host } = makeRenderer(base, fixture);
    const request = (path: string, id = "req", visitor = "Ada", signal?: AbortSignal) =>
      new Request(`https://handoff.example.test${prefix}${path}?id=${id}&visitor=${visitor}`, signal ? { signal } : {});

    it("matches direct Yvee status and document through the Rossa GET adapter", async () => {
      for (const [path, status, marker] of [
        ["/handoff/ok", 200, "matrix-handoff/ok:Ada"],
        ["/denied", 403, 'data-error="403"'],
        ["/redirect", 200, "target-page"],
        ["/unknown", 404, 'data-error="404"'],
        ["/handoff/failure", 422, 'data-error="422"'],
      ] as const) {
        const req = request(path, `matrix-${path.slice(1)}`);
        const direct = await render.withStatus({ url: req.url, signal: req.signal });
        const response = await host.test(req);
        const html = await response.text();

        expect(direct.status, `direct ${path}`).toBe(status);
        expect(response.status, `Rossa ${path}`).toBe(status);
        expect(response.headers.get("content-type"), path).toBe("text/html; charset=utf-8");
        expect(response.headers.get("cache-control"), path).toBe("no-store");
        expect(html, path).toBe(direct.html);
        expect(html, path).toContain(marker);
        expect(html, path).not.toContain("redirect-source");
      }
      expect(fixture.disposed).toHaveLength(10);
    });

    it("keeps concurrent request data separate and disposes each request's data", async () => {
      fixture.disposed.length = 0;
      fixture.fetches.length = 0;
      const [first, second] = await Promise.all([
        host.test(request("/handoff/ok", "left", "Lin")),
        host.test(request("/handoff/ok", "right", "Noor")),
      ]);
      const [firstHtml, secondHtml] = await Promise.all([first.text(), second.text()]);

      expect(first.status).toBe(200);
      expect(second.status).toBe(200);
      expect(firstHtml).toContain('data-request="left"');
      expect(firstHtml).toContain("left:Lin");
      expect(firstHtml).not.toContain("right");
      expect(secondHtml).toContain('data-request="right"');
      expect(secondHtml).toContain("right:Noor");
      expect(secondHtml).not.toContain("left");
      expect(new Set(fixture.disposed)).toEqual(new Set(["left", "right"]));
    });

    it("aborts a pending host render, disposes its request data, then serves a follow-up", async () => {
      fixture.disposed.length = 0;
      let markStarted!: () => void;
      let release!: () => void;
      const started = new Promise<void>(resolve => { markStarted = resolve; });
      const wait = new Promise<void>(resolve => { release = resolve; });
      fixture.hold = { started: markStarted, wait };
      const controller = new AbortController();
      const pending = host.test(request("/handoff/aborted", "abandoned", "Ada", controller.signal));
      await started;
      controller.abort(new Error("client disconnected"));
      const abortedResponse = await pending;
      expect(abortedResponse.status).toBe(500);
      expect(fixture.disposed).toContain("abandoned");

      delete fixture.hold;
      release();
      const response = await host.test(request("/handoff/ok", "follow-up", "Mina"));
      expect(response.status).toBe(200);
      expect(await response.text()).toContain("follow-up:Mina");
      expect(fixture.disposed).toContain("follow-up");
    });
  });
}
