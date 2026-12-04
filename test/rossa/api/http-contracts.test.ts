import { describe, expect, it } from "bun:test";
import {
  Methods,
  Rossa,
  csrf,
  json,
  responseSchema,
  route,
  use,
  z,
  type ctx,
} from "rossa";
import { requestJSON } from "../../../src/yvee/platform/request";

let mutationCount = 0;

@route("/methods")
class MethodContract extends Methods {
  get() { return Response.json({ method: "GET" }); }
  head() { return Response.json({ method: "HEAD" }); }
  post() { mutationCount++; return Response.json({ method: "POST", count: mutationCount }, { status: 201 }); }
  put() { mutationCount++; return Response.json({ method: "PUT", count: mutationCount }); }
  patch() { mutationCount++; return Response.json({ method: "PATCH", count: mutationCount }); }
  delete() { mutationCount++; return Response.json({ method: "DELETE", count: mutationCount }); }
}

const payloadSchema = z.object({ name: z.string().min(1) });
const resultSchema = z.object({ name: z.string().min(1), accepted: z.boolean() });

@route("/contracts")
@use(responseSchema({ 200: resultSchema }))
class RequestContract extends Methods {
  get({ req, res }: ctx) {
    return res.json({ name: req.url.searchParams.get("name") ?? "", accepted: true });
  }
}

@route("/schema")
@use(json(payloadSchema))
class SchemaContract extends Methods {
  post({ body, res }: ctx) {
    return res.json({ name: (body as { name: string }).name, accepted: true });
  }
}

@route("/csrf/header")
@use(csrf())
class HeaderCsrfContract extends Methods {
  private accept() { mutationCount++; return Response.json({ accepted: true, count: mutationCount }); }
  post() { return this.accept(); }
  put() { return this.accept(); }
  patch() { return this.accept(); }
  delete() { return this.accept(); }
}

@route("/csrf/body")
@use(csrf({ mode: "double-submit" }))
class BodyCsrfContract extends Methods {
  post() { mutationCount++; return Response.json({ accepted: true, count: mutationCount }); }
}

@route("/csrf/issue")
class CsrfIssueContract extends Methods {
  get(context: ctx) {
    const issued = csrf.issue(context, { value: "test-token", path: "/" });
    return context.res.json({ csrfToken: issued.token });
  }
}

function createHost(basePath = "") {
  const app = new Rossa({ ...(basePath ? { basePath } : {}) });
  app.register(MethodContract, RequestContract, SchemaContract, HeaderCsrfContract, BodyCsrfContract, CsrfIssueContract);
  return app;
}

const mounts = [
  { label: "root", basePath: "", prefix: "" },
  { label: "nested /journal", basePath: "/journal", prefix: "/journal" },
] as const;

describe("Rossa HTTP method, guard, schema and request contracts", () => {
  for (const mount of mounts) {
    describe(`at ${mount.label}`, () => {
      it("dispatches every declared HTTP method and preserves response semantics", async () => {
        mutationCount = 0;
        const app = createHost(mount.basePath);
        for (const method of ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"] as const) {
          const response = await app.test(new Request(`https://contract.test${mount.prefix}/methods`, { method }));
          expect(response.status).toBe(method === "POST" ? 201 : 200);
          // Rossa.test() returns the in-process handler response before Bun's
          // HTTP server applies wire-level HEAD body suppression.
          expect(await response.json()).toMatchObject({ method });
        }
        expect(mutationCount).toBe(4);

        const options = await app.test(new Request(`https://contract.test${mount.prefix}/methods`, { method: "OPTIONS" }));
        expect(options.status).toBe(204);
        expect(await options.text()).toBe("");
        expect(options.headers.get("allow")?.split(", ").sort()).toEqual([
          "DELETE", "GET", "HEAD", "OPTIONS", "PATCH", "POST", "PUT",
        ]);

        const unsupported = await app.test(new Request(`https://contract.test${mount.prefix}/methods`, { method: "TRACE" }));
        expect(unsupported.status).toBe(404);
        const missing = await app.test(new Request(`https://contract.test${mount.prefix}/missing`));
        expect(missing.status).toBe(404);
        expect(mutationCount).toBe(4);
      });

      it("validates request JSON and response JSON without running rejected handlers", async () => {
        const app = createHost(mount.basePath);
        const good = await app.test(new Request(`https://contract.test${mount.prefix}/schema`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: "Ada" }),
        }));
        expect(good.status).toBe(200);
        expect(await good.json()).toEqual({ name: "Ada", accepted: true });

        const invalid = await app.test(new Request(`https://contract.test${mount.prefix}/schema`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: "" }),
        }));
        expect(invalid.status).toBe(400);
        const wrongContentType = await app.test(new Request(`https://contract.test${mount.prefix}/schema`, {
          method: "POST", headers: { "content-type": "text/plain" }, body: "name=Ada",
        }));
        expect(wrongContentType.status).toBe(415);

        const response = await app.test(new Request(`https://contract.test${mount.prefix}/contracts?name=Ada`));
        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ name: "Ada", accepted: true });
        const invalidResponse = await app.test(new Request(`https://contract.test${mount.prefix}/contracts`));
        expect(invalidResponse.status).toBe(500);
      });

      it("allows Yvee requestJSON to consume a Rossa JSON response", async () => {
        const app = createHost(mount.basePath);
        const value = await requestJSON(`https://contract.test${mount.prefix}/contracts?name=Lin`, {
          validate: (input): input is { name: string; accepted: boolean } =>
            typeof input === "object" && input !== null &&
            "name" in input && input.name === "Lin" &&
            "accepted" in input && input.accepted === true,
          fetch: (async (input, init) => app.test(new Request(input, init))) as typeof fetch,
        });
        expect(value).toEqual({ name: "Lin", accepted: true });
      });

      it("issues CSRF cookies and accepts header tokens only when they match", async () => {
        mutationCount = 0;
        const app = createHost(mount.basePath);
        const issued = await app.test(new Request(`https://contract.test${mount.prefix}/csrf/issue`));
        expect(issued.status).toBe(200);
        expect(await issued.json()).toEqual({ csrfToken: "test-token" });
        expect(issued.headers.get("set-cookie")).toContain("csrf_token=test-token");

        const accepted = await app.test(new Request(`https://contract.test${mount.prefix}/csrf/header`, {
          method: "POST", headers: { cookie: "csrf_token=test-token", "x-csrf-token": "test-token" },
        }));
        expect(accepted.status).toBe(200);
        expect(await accepted.json()).toMatchObject({ accepted: true });
        for (const headers of [
          { cookie: "csrf_token=test-token" },
          { cookie: "csrf_token=test-token", "x-csrf-token": "wrong-token" },
          { "x-csrf-token": "test-token" },
        ]) {
          const rejected = await app.test(new Request(`https://contract.test${mount.prefix}/csrf/header`, { method: "POST", headers }));
          expect(rejected.status).toBe(403);
        }
        expect(mutationCount).toBe(1);
      });

      it("requires CSRF on PUT, PATCH, and DELETE before the handlers can mutate", async () => {
        mutationCount = 0;
        const app = createHost(mount.basePath);
        const url = `https://contract.test${mount.prefix}/csrf/header`;
        for (const method of ["PUT", "PATCH", "DELETE"]) {
          const blocked = await app.test(new Request(url, { method }));
          expect(blocked.status).toBe(403);
        }
        expect(mutationCount).toBe(0);
        for (const method of ["PUT", "PATCH", "DELETE"]) {
          const accepted = await app.test(new Request(url, {
            method,
            headers: { cookie: "csrf_token=test-token", "x-csrf-token": "test-token" },
          }));
          expect(accepted.status).toBe(200);
        }
        expect(mutationCount).toBe(3);
      });

      it("checks double-submit tokens from JSON and URL-encoded form bodies", async () => {
        mutationCount = 0;
        const app = createHost(mount.basePath);
        const jsonOk = await app.test(new Request(`https://contract.test${mount.prefix}/csrf/body`, {
          method: "POST",
          headers: { cookie: "csrf_token=test-token", "content-type": "application/json" },
          body: JSON.stringify({ csrf_token: "test-token", value: "one" }),
        }));
        expect(jsonOk.status).toBe(200);

        const formOk = await app.test(new Request(`https://contract.test${mount.prefix}/csrf/body`, {
          method: "POST",
          headers: { cookie: "csrf_token=test-token", "content-type": "application/x-www-form-urlencoded;charset=UTF-8" },
          body: "csrf_token=test-token&value=two+words",
        }));
        expect(formOk.status).toBe(200);

        for (const request of [
          new Request(`https://contract.test${mount.prefix}/csrf/body`, {
            method: "POST", headers: { cookie: "csrf_token=test-token", "content-type": "application/json" },
            body: JSON.stringify({ csrf_token: "wrong-token" }),
          }),
          new Request(`https://contract.test${mount.prefix}/csrf/body`, {
            method: "POST", headers: { cookie: "csrf_token=test-token", "content-type": "application/x-www-form-urlencoded" },
            body: "csrf_token=wrong-token",
          }),
          new Request(`https://contract.test${mount.prefix}/csrf/body`, {
            method: "POST", headers: { cookie: "csrf_token=test-token", "content-type": "text/plain" }, body: "csrf_token=test-token",
          }),
        ]) {
          const rejected = await app.test(request);
          expect(rejected.status).toBe(403);
        }
        expect(mutationCount).toBe(2);
      });
    });
  }
});
