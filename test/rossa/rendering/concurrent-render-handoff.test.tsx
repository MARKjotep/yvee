import { describe, expect, it } from "bun:test";
import { makeRenderer, type FixtureState } from "./renderer-fixtures";

for (const base of ["/", "/journal"] as const) {
  describe(`concurrent Yvee renders through Rossa at ${base}`, () => {
    it("isolates 50 request payloads and disposes every request", async () => {
      const state: FixtureState = { disposed: [], fetches: [] };
      const { host } = makeRenderer(base, state);
      const prefix = base === "/" ? "" : base;
      const requests = Array.from({ length: 50 }, (_, index) => {
        const id = `request-${String(index).padStart(2, "0")}`;
        const visitor = `visitor-${String(index).padStart(2, "0")}`;
        const url = new URL(`${prefix}/handoff/ok`, "https://concurrency.example.test");
        url.searchParams.set("id", id);
        url.searchParams.set("visitor", visitor);
        return { id, visitor, promise: host.test(new Request(url)) };
      });

      const responses = await Promise.all(requests.map(({ promise }) => promise));
      const documents = await Promise.all(responses.map(response => response.text()));

      expect(responses.map(response => response.status)).toEqual(Array(50).fill(200));
      for (const [index, { id, visitor }] of requests.entries()) {
        const html = documents[index]!;
        expect(html).toContain(`data-request="${id}"`);
        expect(html).toContain(`${id}:${visitor}`);
        for (const other of requests) {
          if (other.id === id) continue;
          expect(html).not.toContain(`data-request="${other.id}"`);
          expect(html).not.toContain(`${other.id}:${other.visitor}`);
        }
      }

      expect(state.fetches).toHaveLength(50);
      expect(new Set(state.fetches)).toEqual(new Set(requests.map(({ id }) => id)));
      expect(state.disposed).toHaveLength(50);
      expect(new Set(state.disposed)).toEqual(new Set(requests.map(({ id }) => id)));
    });
  });
}
