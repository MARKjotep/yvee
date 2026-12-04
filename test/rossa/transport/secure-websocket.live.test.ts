import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createFullStackHost } from "../full-stack/full-stack-host";

const enabled = process.env.YVEE_ROSSA_SOCKET_LIVE === "1";
// The DOM declarations expose protocol strings only. Bun also accepts TLS and header options.
const BunWebSocket = WebSocket as typeof WebSocket & {
  new (url: string, options: Bun.WebSocketOptions): WebSocket;
};

function waitForSocket<K extends "message" | "close">(
  socket: WebSocket,
  type: K,
): Promise<WebSocketEventMap[K]> {
  const scope = new AbortController();
  const timeout = AbortSignal.timeout(3_000);
  return new Promise((resolve, reject) => {
    const options = { once: true, signal: scope.signal };
    socket.addEventListener(type, event => {
      scope.abort();
      resolve(event);
    }, options);
    if (type === "message") {
      socket.addEventListener("error", () => {
        scope.abort();
        reject(new Error("WebSocket failed before receiving a message."));
      }, options);
    }
    timeout.addEventListener("abort", () => {
      scope.abort();
      reject(new Error(`Timed out waiting for WebSocket ${type}.`));
    }, options);
  });
}

describe.skipIf(!enabled)("Rossa over trusted loopback TLS", () => {
  let directory: string | undefined;
  let cert: Bun.BunFile;
  let key: Bun.BunFile;

  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), "yvee-rossa-tls-"));
    const config = join(directory, "openssl.cnf");
    await writeFile(config, [
      "[req]", "distinguished_name = dn", "prompt = no", "x509_extensions = server",
      "[dn]", "CN = 127.0.0.1",
      "[server]", "subjectAltName = IP:127.0.0.1", "basicConstraints = critical,CA:FALSE",
      "keyUsage = digitalSignature,keyEncipherment", "extendedKeyUsage = serverAuth",
    ].join("\n"));
    cert = Bun.file(join(directory, "cert.pem"));
    key = Bun.file(join(directory, "key.pem"));
    const generated = Bun.spawnSync([
      "openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2",
      "-config", config, "-keyout", key.name!, "-out", cert.name!,
    ]);
    if (generated.exitCode !== 0) {
      throw new Error(`Could not generate the loopback certificate: ${generated.stderr.toString()}`);
    }
  });

  afterAll(async () => { if (directory) await rm(directory, { recursive: true, force: true }); });

  for (const base of ["/", "/journal"]) {
    describe(`secure WebSocket at ${base}`, () => {
      const { host } = createFullStackHost(base);
      let server: Awaited<ReturnType<typeof host.start>>;

      beforeAll(async () => {
        server = await host.start({ hostname: "127.0.0.1", port: 0, tls: { cert, key } });
      });
      afterAll(async () => { await server?.stop(true); });

      function socketURL() {
        const prefix = base === "/" ? "" : base;
        return `wss://127.0.0.1:${server.port}${prefix}/ws/tls`;
      }

      it("verifies HTTPS and round-trips WSS JSON without disabling certificate verification", async () => {
        const prefix = base === "/" ? "" : base;
        const tls = { ca: cert, rejectUnauthorized: true };
        const token = await fetch(new URL(`${prefix}/csrf`, server.url), {
          tls, signal: AbortSignal.timeout(3_000),
        });
        expect(token.status).toBe(200);
        expect(token.headers.getSetCookie()).toHaveLength(1);
        expect(token.headers.get("set-cookie")).toMatch(/; Secure(?:;|$)/i);
        await token.body?.cancel();

        const socket = new BunWebSocket(socketURL(), { tls, headers: { origin: server.url.origin } });
        try {
          expect(JSON.parse(String((await waitForSocket(socket, "message")).data))).toEqual({ text: "connected" });
          const reply = waitForSocket(socket, "message");
          socket.send(JSON.stringify({ text: "over TLS" }));
          expect(JSON.parse(String((await reply).data))).toEqual({ text: "over TLS" });
          const closed = waitForSocket(socket, "close");
          socket.close(1000, "done");
          expect((await closed).code).toBe(1000);
        } finally {
          if (socket.readyState < WebSocket.CLOSING) socket.close();
        }
      });

      it("does not establish a connection with an untrusted certificate or a disallowed Origin", async () => {
        for (const options of [
          { headers: { origin: server.url.origin } },
          { tls: { ca: cert, rejectUnauthorized: true }, headers: { origin: "https://unrelated.test" } },
        ]) {
          const socket = new BunWebSocket(socketURL(), options);
          let opened = false;
          socket.addEventListener("open", () => { opened = true; });
          try {
            expect((await waitForSocket(socket, "close")).code).toBe(1006);
            expect(opened).toBe(false);
          } finally {
            if (socket.readyState < WebSocket.CLOSING) socket.close();
          }
        }
      }, 7_000);
    });
  }
});
