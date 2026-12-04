import { describe, expect, it } from "bun:test";
import {
  Methods,
  JWTAuthService,
  Rossa,
  authBearer,
  contentType,
  cors,
  json,
  jwtAuth,
  route as httpRoute,
  use as httpUse,
  z,
  type ctx,
} from "rossa";
import { Page, route as pageRoute, Yvee } from "../../../src/yvee";
import { requestJSON } from "../../../src/yvee/platform/request";

type Mount = "/" | "/journal";

const payloadSchema = z.object({ message: z.string().min(1) });
const trustedOrigin = "https://app.example.test";
const validToken = "fixture-authorized-token";

function createHost(base: Mount) {
  const prefix = base === "/" ? "" : base;
  const counts = { rendererEntries: 0, pageBodies: 0, apiHandlers: 0, yveeGuardRuns: 0 };
  const yvee = new Yvee({ base, history: false });

  @pageRoute("/secure/:action")
  class SecurePage extends Page {
    override body() {
      counts.pageBodies++;
      return `secure:${this.params.action}`;
    }
  }

  @pageRoute("/target")
  class TargetPage extends Page {
    override body() {
      counts.pageBodies++;
      return "authorized-target";
    }
  }

  yvee.register(SecurePage, TargetPage);
  yvee.use(({ url }) => {
    counts.yveeGuardRuns++;
    if (url.path.endsWith("/deny")) return { kind: "stop" };
    if (url.path.endsWith("/redirect")) {
      return { kind: "redirect", to: `${prefix}/target` };
    }
    return { kind: "allow" };
  });

  const render = yvee.server();

  @httpRoute("/secure/:action")
  @httpUse(authBearer((_context, token) => token === validToken))
  class SecureSsrRoute extends Methods {
    async get({ req }: ctx) {
      counts.rendererEntries++;
      const { html, status } = await render.withStatus({
        url: req.request.url,
        signal: req.request.signal,
      });
      return new Response(html, {
        status,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
  }

  @httpRoute("/api/report")
  @httpUse(authBearer((_context, token) => token === validToken))
  @httpUse(cors({ origin: trustedOrigin }))
  @httpUse(contentType("application/json"))
  @httpUse(json(payloadSchema))
  class ProtectedApi extends Methods {
    post({ body, res }: ctx) {
      counts.apiHandlers++;
      return res.json({ accepted: (body as { message: string }).message });
    }
  }

  const host = new Rossa({ basePath: prefix });
  host.register(SecureSsrRoute, ProtectedApi);
  return { host, prefix, counts };
}

for (const base of ["/", "/journal"] as const) {
  describe(`Rossa HTTP authorization and Yvee SSR guards at ${base}`, () => {
    it("denies direct SSR requests before renderer entry and composes authorized Yvee decisions", async () => {
      const { host, prefix, counts } = createHost(base);
      const url = (path: string) => `https://guard.example.test${prefix}${path}`;

      const deniedByRossa = await host.test(new Request(url("/secure/allow")));
      expect(deniedByRossa.status).toBe(401);
      expect(await deniedByRossa.text()).not.toContain("secure:allow");
      expect(counts.rendererEntries).toBe(0);
      expect(counts.pageBodies).toBe(0);
      expect(counts.yveeGuardRuns).toBe(0);

      const allowed = await host.test(new Request(url("/secure/allow"), {
        headers: { authorization: `Bearer ${validToken}` },
      }));
      expect(allowed.status).toBe(200);
      expect(allowed.headers.get("content-type")).toBe("text/html; charset=utf-8");
      expect(await allowed.text()).toContain("secure:allow");
      expect(counts.rendererEntries).toBe(1);
      expect(counts.pageBodies).toBe(1);
      expect(counts.yveeGuardRuns).toBe(1);

      const deniedByYvee = await host.test(new Request(url("/secure/deny"), {
        headers: { authorization: `Bearer ${validToken}` },
      }));
      const deniedHtml = await deniedByYvee.text();
      expect(deniedByYvee.status).toBe(403);
      expect(deniedHtml).toContain('data-error="403"');
      expect(deniedHtml).not.toContain("secure:deny");
      expect(counts.rendererEntries).toBe(2);
      expect(counts.pageBodies).toBe(1);
      expect(counts.yveeGuardRuns).toBe(2);

      const redirected = await host.test(new Request(url("/secure/redirect"), {
        headers: { authorization: `Bearer ${validToken}` },
      }));
      const redirectedHtml = await redirected.text();
      expect(redirected.status).toBe(200);
      expect(redirectedHtml).toContain("authorized-target");
      expect(redirectedHtml).not.toContain("secure:redirect");
      expect(counts.rendererEntries).toBe(3);
      expect(counts.pageBodies).toBe(2);
      expect(counts.yveeGuardRuns).toBe(4);
    });

    it("checks Rossa JWT identity before passing request data to Yvee", async () => {
      const store = { save: async () => {}, consume: async () => false };
      const signer = new JWTAuthService<{ sub: string }>(store, "local-fixture-signing-key");
      const otherSigner = new JWTAuthService<{ sub: string }>(store, "another-fixture-signing-key");
      const prefix = base === "/" ? "" : base;
      const app = new Yvee<{ subject?: string }>({ base, history: false });
      let rendered = 0;

      @pageRoute("/identity")
      class IdentityPage extends Page<{ subject?: string }> {
        override body() {
          rendered += 1;
          return `Signed in as ${this.data.subject ?? "unknown"}`;
        }
      }
      app.register(IdentityPage);
      const render = app.server();

      @httpRoute("/identity")
      @httpUse(jwtAuth(signer))
      class IdentityRoute extends Methods {
        async get({ req, jwtData }: ctx) {
          const { html, status } = await render.withStatus({
            url: req.request.url,
            signal: req.request.signal,
            data: { subject: String(jwtData.sub) },
          });
          return new Response(html, { status });
        }
      }

      const host = new Rossa({ basePath: prefix });
      host.register(IdentityRoute);
      const url = `https://guard.example.test${prefix}/identity`;
      const untrusted = otherSigner.sign({ sub: "different" });
      const denied = await host.test(new Request(url, { headers: { authorization: `Bearer ${untrusted}` } }));
      expect(denied.status).toBe(401);
      expect(denied.headers.get("www-authenticate")).toBe("Bearer");
      expect(await denied.text()).not.toContain(untrusted);
      expect(rendered).toBe(0);

      const valid = signer.sign({ sub: "fixture-operator" });
      const accepted = await host.test(new Request(url, { headers: { authorization: `Bearer ${valid}` } }));
      expect(accepted.status).toBe(200);
      const html = await accepted.text();
      expect(html).toContain("Signed in as fixture-operator");
      expect(html).not.toContain(valid);
      expect(rendered).toBe(1);
    });

    it("keeps direct API authorization, content and Origin policy independent from Yvee UI guards", async () => {
      const { host, prefix, counts } = createHost(base);
      const endpoint = `https://guard.example.test${prefix}/api/report`;
      const transport = (async (input, init) => host.test(new Request(input, init))) as typeof fetch;
      const validate = (value: unknown): value is { accepted: string } =>
        typeof value === "object" && value !== null &&
        "accepted" in value && typeof value.accepted === "string";

      const unauthorized = await host.test(new Request(endpoint, {
        method: "POST",
        headers: {
          origin: trustedOrigin,
          "content-type": "application/json",
          "x-yvee-ui-access": "allow",
        },
        body: JSON.stringify({ message: "should not run" }),
      }));
      expect(unauthorized.status).toBe(401);
      expect(counts.apiHandlers).toBe(0);
      expect(counts.rendererEntries).toBe(0);
      expect(counts.yveeGuardRuns).toBe(0);

      const wrongOrigin = await host.test(new Request(endpoint, {
        method: "POST",
        headers: {
          authorization: `Bearer ${validToken}`,
          origin: "https://untrusted.example.test",
          "content-type": "application/json",
        },
        body: JSON.stringify({ message: "wrong origin" }),
      }));
      expect(wrongOrigin.status).toBe(403);
      expect(counts.apiHandlers).toBe(0);
      expect(counts.yveeGuardRuns).toBe(0);

      let contentFailureStatus: number | undefined;
      await expect(requestJSON(endpoint, {
        method: "POST",
        headers: {
          authorization: `Bearer ${validToken}`,
          origin: trustedOrigin,
          "content-type": "text/plain",
        },
        body: JSON.stringify({ message: "wrong content type" }),
        validate,
        fetch: transport,
        onDiagnostic: diagnostic => { contentFailureStatus = diagnostic.status; },
      })).rejects.toThrow("Content-Type must be application/json");
      expect(contentFailureStatus).toBe(415);
      expect(counts.apiHandlers).toBe(0);

      const result = await requestJSON(endpoint, {
        method: "POST",
        headers: {
          authorization: `Bearer ${validToken}`,
          origin: trustedOrigin,
          "content-type": "application/json",
        },
        body: JSON.stringify({ message: "saved" }),
        validate,
        fetch: transport,
      });
      expect(result).toEqual({ accepted: "saved" });
      expect(counts.apiHandlers).toBe(1);
      expect(counts.rendererEntries).toBe(0);
      expect(counts.yveeGuardRuns).toBe(0);
    });
  });
}
