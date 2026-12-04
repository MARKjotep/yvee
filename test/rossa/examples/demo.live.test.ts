import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { createConnection } from "node:net";
import { fetchWithTimeout, startLiveDemo, type LiveDemo } from "../harness/live-server";

const live = process.env.YVEE_ROSSA_LIVE === "1";
const mountCases = ["/", "/journal"] as const;
const titleByPath: Record<string, string> = {
  "/": "Home route",
  "/tasks": "Task list",
  "/dashboard": "Dashboard",
  "/metadata": "One request, two runtimes.",
  "/articles/glasshouse-morning": "A Morning in the Glasshouse",
  "/articles/winter-seeds": "Saving Seeds for Winter",
};

function fullPath(base: string, path: string): string {
  return `${base === "/" ? "" : base}${path}` || "/";
}

async function responseText(demo: LiveDemo, path: string, init?: RequestInit) {
  const response = await fetchWithTimeout(demo.url(path), init);
  return { response, body: await response.text() };
}

function htmlAssetUrls(html: string): string[] {
  const urls = new Set<string>();
  for (const match of html.matchAll(/(?:href|src|content)="([^"]+)"/g)) {
    const value = match[1];
    if (value && !value.startsWith("#") && !value.startsWith("data:")) urls.add(value);
  }
  return [...urls];
}

function waitForSocketEvent<T extends Event>(socket: WebSocket, name: string, timeoutMs = 4_000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error(`Timed out waiting for WebSocket ${name}.`));
    }, timeoutMs);
    const cleanup = () => {
      clearTimeout(timer);
      socket.removeEventListener(name, onEvent as EventListener);
      socket.removeEventListener("error", onError);
    };
    const onEvent = (event: Event) => {
      cleanup();
      resolve(event as T);
    };
    const onError = () => {
      cleanup();
      reject(new Error(`WebSocket errored before ${name}.`));
    };
    socket.addEventListener(name, onEvent as EventListener, { once: true });
    socket.addEventListener("error", onError, { once: true });
  });
}

async function connect(demo: LiveDemo): Promise<WebSocket> {
  const socket = new WebSocket(demo.url("/ws/chat").replace(/^http/, "ws"));
  await waitForSocketEvent(socket, "open");
  return socket;
}

function nextMessage(socket: WebSocket): Promise<string> {
  return waitForSocketEvent<MessageEvent>(socket, "message").then((event) => String(event.data));
}

function expectNoMessage(socket: WebSocket, timeoutMs = 250): Promise<boolean> {
  return new Promise((resolve) => {
    const finish = (received: boolean) => {
      clearTimeout(timer);
      socket.removeEventListener("message", onMessage);
      resolve(received);
    };
    const onMessage = () => finish(true);
    const timer = setTimeout(() => finish(false), timeoutMs);
    socket.addEventListener("message", onMessage, { once: true });
  });
}

function closeSocket(socket: WebSocket): Promise<void> {
  if (socket.readyState === WebSocket.CLOSED) return Promise.resolve();
  const closed = waitForSocketEvent(socket, "close");
  socket.close(1000, "test cleanup");
  return closed.then(() => undefined);
}

async function deniedOriginHandshake(demo: LiveDemo): Promise<string> {
  const target = new URL(demo.url("/ws/chat"));
  const socket = createConnection(Number(target.port), target.hostname);
  const chunks: Buffer[] = [];
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.destroy();
      reject(new Error("Timed out waiting for denied Origin handshake response."));
    }, 2_000);
    socket.on("connect", () => {
      socket.write([
        `GET ${target.pathname} HTTP/1.1`,
        `Host: ${target.host}`,
        "Upgrade: websocket",
        "Connection: Upgrade",
        "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==",
        "Sec-WebSocket-Version: 13",
        "Origin: https://not-the-listener.example",
        "\r\n",
      ].join("\r\n"));
    });
    socket.on("data", (chunk) => {
      chunks.push(Buffer.from(chunk));
      const text = Buffer.concat(chunks).toString("utf8");
      if (/^HTTP\/1\.1 \d{3}/m.test(text) && !/^HTTP\/1\.1 101/m.test(text)) {
        clearTimeout(timer);
        socket.end();
        resolve(text);
      }
    });
    socket.on("close", () => {
      clearTimeout(timer);
      resolve(Buffer.concat(chunks).toString("utf8"));
    });
    socket.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

for (const basePath of mountCases) {
  describe.skipIf(!live)(`live Bun demo at ${basePath}`, () => {
    let demo: LiveDemo;

    beforeAll(async () => {
      demo = await startLiveDemo({ basePath, production: true });
    }, 60_000);

    afterAll(async () => {
      await demo?.close();
    });

    it("serves Yvee SSR routes, registered and unregistered 404s, and request payloads", async () => {
      const routes = [
        ["/", 200], ["/tasks", 200], ["/dashboard", 200], ["/metadata", 200],
        ["/articles/glasshouse-morning", 200], ["/articles/winter-seeds", 200],
        ["/articles/unknown-slug", 404], ["/missing-page", 404], ["/not-registered", 404],
      ] as const;
      const articleBodies: string[] = [];
      for (const [path, status] of routes) {
        const { response, body } = await responseText(demo, path);
        expect(response.status, path).toBe(status);
        expect(response.headers.get("content-type"), path).toContain("text/html");
        expect(body, path).toContain("<body");
        if (path in titleByPath) expect(body, path).toContain(titleByPath[path]!);
        if (path.startsWith("/articles/")) articleBodies.push(body);
        if (path === "/metadata") {
          expect(body).toContain("application/json");
          expect(body).toContain('"requestId"');
          expect(body).toContain(`"path":"${fullPath(basePath, path)}"`);
        }
      }
      expect(articleBodies[0]).not.toBe(articleBodies[1]);

      const valid = await fetchWithTimeout(demo.url("/api/ssr-payload"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ requestId: "live-demo", visitor: { name: "Ada" } }),
      });
      expect(valid.status).toBe(200);
      expect(await valid.json()).toMatchObject({ accepted: true, method: "POST", receivedRequestId: "live-demo", receivedVisitor: "Ada" });

      const invalid = await fetchWithTimeout(demo.url("/api/ssr-payload"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{invalid",
      });
      expect(invalid.status).toBe(400);

      const methodMiss = await fetchWithTimeout(demo.url("/tasks"), { method: "POST" });
      expect(methodMiss.status).toBeGreaterThanOrEqual(400);
      expect(methodMiss.headers.get("content-type") ?? "").not.toContain("text/html");
      expect(await methodMiss.text()).not.toContain("<body");

      const registeredMiss = await fetchWithTimeout(demo.url("/missing-page"));
      const unregisteredMiss = await fetchWithTimeout(demo.url("/not-registered"));
      expect(registeredMiss.status).toBe(404);
      expect(unregisteredMiss.status).toBe(404);
      expect(await registeredMiss.text()).toContain("Page not found");
      expect(await unregisteredMiss.text()).toContain("Page not found");
    });

    it("follows emitted CSS, image, entry and split assets with GET/HEAD parity", async () => {
      const { response, body } = await responseText(demo, "/");
      expect(response.status).toBe(200);
      const emitted = htmlAssetUrls(body).map((value) => new URL(value, demo.url("/")));
      const cssUrl = emitted.find((value) => value.pathname.endsWith(".css"));
      const imageUrl = emitted.find((value) => value.pathname.endsWith(".png"));
      const entryUrl = emitted.find((value) => value.pathname.endsWith(".js"));
      expect(cssUrl, "SSR stylesheet URL").toBeDefined();
      expect(imageUrl, "SSR image URL").toBeDefined();
      expect(entryUrl, "SSR module entry URL").toBeDefined();

      const css = await fetchWithTimeout(cssUrl!);
      expect(css.status).toBe(200);
      expect(css.headers.get("content-type")).toContain("text/css");
      const cssBody = await css.text();
      const cssImage = cssBody.match(/url\(["']?([^"')]+\.(?:png|webp|svg))["']?\)/i)?.[1];
      const image = await fetchWithTimeout(imageUrl!);
      expect(image.status).toBe(200);
      expect(image.headers.get("content-type")).toMatch(/^image\//);

      const entry = await fetchWithTimeout(entryUrl!);
      expect(entry.status).toBe(200);
      expect(entry.headers.get("content-type")).toContain("javascript");
      const entryBody = await entry.text();
      const splitPath = entryBody.match(/(?:from\s*|import\s*\()(["'])(\.\.?\/[^"']+\.js)\1/)?.[2];
      expect(splitPath, "split JavaScript import in entry").toBeDefined();
      const splitUrl = new URL(splitPath!, entryUrl);
      const split = await fetchWithTimeout(splitUrl);
      expect(split.status).toBe(200);
      expect(split.headers.get("content-type")).toContain("javascript");

      for (const asset of [cssUrl!, imageUrl!, entryUrl!, splitUrl]) {
        const get = await fetchWithTimeout(asset);
        const head = await fetchWithTimeout(asset, { method: "HEAD" });
        expect(head.status, asset.pathname).toBe(get.status);
        expect(head.headers.get("content-type"), asset.pathname).toBe(get.headers.get("content-type"));
        expect(await head.text(), asset.pathname).toBe("");
        const etag = get.headers.get("etag");
        if (etag) {
          const conditional = await fetchWithTimeout(asset, { headers: { "if-none-match": etag } });
          expect([200, 304]).toContain(conditional.status);
        }
      }
      if (cssImage) {
        const nestedImageUrl = new URL(cssImage, cssUrl);
        expect(nestedImageUrl.pathname).toContain(fullPath(basePath, "/assets/"));
        const nestedImage = await fetchWithTimeout(nestedImageUrl);
        expect(nestedImage.status).toBe(200);
        expect(nestedImage.headers.get("content-type")).toMatch(/^image\//);
      }

      const missing = await fetchWithTimeout(demo.url("/client/not-a-real-chunk.js"));
      const missingBody = await missing.text();
      expect(missing.status).toBe(404);
      expect(missingBody).not.toContain("<body");
      expect(missingBody).toBe("");
    });

    it("accepts same-origin chat, rejects a foreign Origin, and reconnects cleanly", async () => {
      const denied = await deniedOriginHandshake(demo);
      expect(denied).toMatch(/^HTTP\/1\.1 403/m);

      const first = await connect(demo);
      const second = await connect(demo);
      try {
        const firstMessage = nextMessage(first);
        const secondMessage = nextMessage(second);
        first.send(JSON.stringify({ text: "  hello from live test  " }));
        expect(JSON.parse(await firstMessage)).toMatchObject({ text: "hello from live test" });
        expect(JSON.parse(await secondMessage)).toMatchObject({ text: "hello from live test" });

        first.send(JSON.stringify({ text: "   " }));
        expect(await expectNoMessage(first)).toBe(false);
        expect(await expectNoMessage(second)).toBe(false);
        first.send("not valid JSON");
        expect(await expectNoMessage(first)).toBe(false);
        expect(await expectNoMessage(second)).toBe(false);

        const validAfterInvalid = nextMessage(first);
        const peerAfterInvalid = nextMessage(second);
        first.send(JSON.stringify({ text: "still connected" }));
        expect(JSON.parse(await validAfterInvalid)).toMatchObject({ text: "still connected" });
        expect(JSON.parse(await peerAfterInvalid)).toMatchObject({ text: "still connected" });
      } finally {
        await Promise.all([closeSocket(first), closeSocket(second)]);
      }

      const reconnected = await connect(demo);
      const peer = await connect(demo);
      try {
        const senderReceipt = nextMessage(reconnected);
        const peerReceipt = nextMessage(peer);
        reconnected.send(JSON.stringify({ text: "after reconnect" }));
        expect(JSON.parse(await senderReceipt)).toMatchObject({ text: "after reconnect" });
        expect(JSON.parse(await peerReceipt)).toMatchObject({ text: "after reconnect" });
      } finally {
        await Promise.all([closeSocket(reconnected), closeSocket(peer)]);
      }
    });
  });
}
