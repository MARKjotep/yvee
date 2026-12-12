import { expect, test } from "bun:test";
import { brotliDecompressSync, gunzipSync } from "node:zlib";
import { encodeBody, traffic } from "../../scripts/packed-route-trace";

test("serves compressed payloads the browser actually accepts", () => {
  const source = Buffer.from("a repeated asset ".repeat(200));
  const br = encodeBody(source, "gzip, br");
  const gzip = encodeBody(source, "br;q=0, gzip");
  const none = encodeBody(source, "br;q=0, gzip;q=0");
  expect(br.encoding).toBe("br");
  expect(brotliDecompressSync(br.body)).toEqual(source);
  expect(gzip.encoding).toBe("gzip");
  expect(gunzipSync(gzip.body)).toEqual(source);
  expect(none).toEqual({ encoding: "identity", body: source });
});

test("records both transfers even when a retry uses the same URL", () => {
  const first = { url: "/app.js", kind: "js", encoding: "br", encoded: 50, decoded: 150 } as const;
  const style = { url: "/page.css", kind: "css", encoding: "gzip", encoded: 2, decoded: 10 } as const;
  expect(traffic([first, first, style])).toEqual({
    counts: { html: 0, js: 2, css: 1 }, encoded: { html: 0, js: 100, css: 2 },
    decoded: { html: 0, js: 300, css: 10 }, uniqueUrls: ["/app.js", "/page.css"],
  });
});
