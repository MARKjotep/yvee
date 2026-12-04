import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { fetchWithTimeout, startLiveServer, type LiveDemo } from "../harness/live-server";

const live = process.env.YVEE_ROSSA_LIVE === "1";
const hosts = [
  {
    name: "Yvee Bun demo",
    entry: "examples/yvee-bun/server.ts",
    portEnv: "YVEE_BUN_PORT",
    basePathEnv: "YVEE_BUN_BASE_PATH",
    startupPath: "/",
    missingMarker: "Page not found",
  },
  {
    name: "SEO example",
    entry: "examples/seo/server.ts",
    portEnv: "YVEE_SEO_PORT",
    basePathEnv: "YVEE_SEO_BASE_PATH",
    startupPath: "/",
    publicOrigin: "https://compat.example.test",
    missingMarker: "Article not found",
  },
  {
    name: "analytics example",
    entry: "examples/site-analytics/server.ts",
    portEnv: "YVEE_ANALYTICS_PORT",
    basePathEnv: "YVEE_ANALYTICS_BASE_PATH",
    startupPath: "/",
    analytics: true,
    missingMarker: "Page not found",
  },
] as const;

function fullPath(base: string, path: string) {
  return `${base === "/" ? "" : base}${path}` || "/";
}

function entryAsset(html: string, origin: string): URL {
  const match = html.match(/(?:src|href)="([^"]+\.js(?:\?[^"]*)?)"/);
  if (!match?.[1]) throw new Error("Expected a client JavaScript URL in rendered HTML.");
  return new URL(match[1], origin);
}

for (const basePath of ["/", "/journal"] as const) {
  for (const config of hosts) {
    describe.skipIf(!live)(`${config.name} host fallback at ${basePath}`, () => {
      let demo: LiveDemo;

      beforeAll(async () => {
        demo = await startLiveServer({
          entry: config.entry,
          portEnv: config.portEnv,
          basePathEnv: config.basePathEnv,
          basePath,
          startupPath: config.startupPath,
          ...("publicOrigin" in config && config.publicOrigin ? { publicOriginEnv: "YVEE_PUBLIC_ORIGIN", publicOrigin: config.publicOrigin } : {}),
          ...("analytics" in config && config.analytics ? {
            env: ({ outputDir, origin }) => ({
              YVEE_ANALYTICS_ORIGIN: origin,
              YVEE_ANALYTICS_ENABLED: "1",
              YVEE_ANALYTICS_DB: `${outputDir}/analytics.sqlite`,
            }),
          } : {}),
        });
      }, 90_000);

      afterAll(async () => { await demo?.close(); });

      it("separates host page fallback, Yvee route status, static and API namespaces", async () => {
        const rootPath = fullPath(basePath, "/");
        const root = await fetchWithTimeout(`${demo.origin}${rootPath}`);
        const rootHtml = await root.text();
        expect(root.status).toBe(200);
        expect(root.headers.get("content-type") ?? "").toContain("text/html");
        expect(root.headers.get("cache-control")).toBe("no-store");
        expect(rootHtml).toContain("<body");

        const missingPath = fullPath(basePath, "/host-fallback-missing");
        const missing = await fetchWithTimeout(`${demo.origin}${missingPath}`);
        const missingHtml = await missing.text();
        expect(missing.status).toBe(404);
        expect(missing.headers.get("content-type") ?? "").toContain("text/html");
        expect(missing.headers.get("cache-control")).toBe("no-store");
        expect(missingHtml).toContain('data-error="404"');
        expect(missingHtml).toContain(config.missingMarker);

        const asset = entryAsset(rootHtml, demo.origin);
        expect(asset.pathname).toContain(fullPath(basePath, "/client/"));
        const assetGet = await fetchWithTimeout(asset);
        const assetHead = await fetchWithTimeout(asset, { method: "HEAD" });
        expect(assetGet.status).toBe(200);
        expect(assetGet.headers.get("content-type") ?? "").toContain("javascript");
        expect(assetHead.status).toBe(assetGet.status);
        expect(await assetHead.text()).toBe("");

        const missingAsset = await fetchWithTimeout(`${demo.origin}${fullPath(basePath, "/client/not-a-real-chunk.js")}`);
        expect(missingAsset.status).toBe(404);
        expect(missingAsset.headers.get("content-type") ?? "").not.toContain("text/html");

        const sibling = await fetchWithTimeout(`${demo.origin}/journalist/host-boundary`);
        const siblingHtml = await sibling.text();
        expect(sibling.status).toBe(404);
        expect(sibling.headers.get("content-type") ?? "").toContain("text/html");
        // The example host fallback is broad for GET; Yvee's base scoping then
        // supplies this out-of-mount 404 document.
        expect(siblingHtml).toContain('data-error="404"');

        for (const method of ["HEAD", "POST"] as const) {
          const response = await fetchWithTimeout(`${demo.origin}${rootPath}`, { method });
          expect(response.status, `${method} page handler`).toBe(404);
          expect(response.headers.get("content-type") ?? "", `${method} page handler`).not.toContain("text/html");
        }

        if (config.name === "Yvee Bun demo") {
          const api = await fetchWithTimeout(`${demo.origin}${fullPath(basePath, "/api/ssr-payload")}`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ requestId: "t792-live", visitor: { name: "Rae" } }),
          });
          expect(api.status).toBe(200);
          expect(await api.json()).toMatchObject({ accepted: true, method: "POST", receivedRequestId: "t792-live", receivedVisitor: "Rae" });
        } else if (config.name === "analytics example") {
          const api = await fetchWithTimeout(`${demo.origin}${fullPath(basePath, "/analytics")}`, {
            method: "POST",
            headers: { origin: demo.origin, "content-type": "application/json" },
            body: JSON.stringify({
              name: "page_view",
              eventId: "53a6fdcb-8fe0-4c77-b0a8-2cf22de0ad1a",
              route: "/articles/:slug",
              source: "mount",
              commitMs: 1,
            }),
          });
          expect(api.status).toBe(204);
          const unsupportedApiMethod = await fetchWithTimeout(`${demo.origin}${fullPath(basePath, "/analytics")}`);
          expect(unsupportedApiMethod.status).toBe(404);
          expect(unsupportedApiMethod.headers.get("content-type") ?? "").not.toContain("text/html");
        } else {
          const api = await fetchWithTimeout(`${demo.origin}${fullPath(basePath, "/api/not-a-route")}`, { method: "POST" });
          expect(api.status).toBe(404);
          expect(api.headers.get("content-type") ?? "").not.toContain("text/html");
        }
      });

      it("keeps parallel page requests distinguishable when the host exposes request data", async () => {
        if (config.name !== "Yvee Bun demo") return;
        const path = fullPath(basePath, "/metadata");
        const responses = await Promise.all([
          fetchWithTimeout(`${demo.origin}${path}?request=alpha`),
          fetchWithTimeout(`${demo.origin}${path}?request=beta`),
        ]);
        const bodies = await Promise.all(responses.map(response => response.text()));
        expect(responses.map(response => response.status)).toEqual([200, 200]);
        expect(bodies[0]).toContain('"path":"');
        expect(bodies[0]).not.toBe(bodies[1]);
        const ids = bodies.map(body => body.match(/"requestId":"([^"]+)"/)?.[1]);
        expect(ids[0]).toBeDefined();
        expect(ids[1]).toBeDefined();
        expect(ids[0]).not.toBe(ids[1]);
      });
    });
  }
}
