import { describe, expect, it } from "bun:test";
import { createSqliteDatabase } from "rossa";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createAdminHost } from "./admin-host";
import {
  adminSessionCookie, fixtureAdminEmail, fixtureAdminPin, openAdminStore,
  pinLifetimeMs, sessionLifetimeMs,
} from "./admin-store";

const origin = "https://admin-fixture.test";

async function withAdminFixture(base: string, exercise: (fixture: Awaited<ReturnType<typeof createFixture>>) => Promise<void>) {
  const directory = await mkdtemp(join(tmpdir(), "yvee-admin-security-"));
  try {
    const fixture = await createFixture(base, join(directory, "test.sqlite"));
    try {
      await exercise(fixture);
    } finally {
      await fixture.close();
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

async function createFixture(base: string, path: string) {
  let time = 1_000;
  const store = await openAdminStore(path, () => time);
  const inspection = await createSqliteDatabase(path).catch(async error => {
    await store.close();
    throw error;
  });
  const host = createAdminHost(base, store);
  const prefix = base === "/" ? "" : base;

  function request(pathname: string, init?: RequestInit) {
    return host.test(new Request(`${origin}${prefix}${pathname}`, init));
  }

  async function csrfHeaders() {
    const response = await request("/api/admin/csrf");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("set-cookie")).toMatch(/; SameSite=Strict/i);
    const { csrfToken } = await response.json() as { csrfToken: string };
    return {
      cookie: `csrf_token=${csrfToken}`,
      "x-csrf-token": csrfToken,
      "content-type": "application/json",
      origin,
    };
  }

  function post(pathname: string, headers: HeadersInit, body?: object) {
    return request(`/api/admin/${pathname}`, {
      method: "POST", headers, ...(body ? { body: JSON.stringify(body) } : {}),
    });
  }

  return {
    inspection: inspection.db,
    request,
    csrfHeaders,
    post,
    advance(ms: number) { time += ms; },
    async close() {
      try { await inspection.close(); }
      finally { await store.close(); }
    },
  };
}

for (const base of ["/", "/journal"]) {
  describe(`SQLite admin security at ${base}`, () => {
    it("starts unverified, verifies once, and authorizes SSR and API until logout", async () => {
      await withAdminFixture(base, async ({ inspection, request, csrfHeaders, post }) => {
        const readAdmin = () => inspection`SELECT email, verified_at FROM admin`;
        expect(await readAdmin()).toEqual([{ email: fixtureAdminEmail, verified_at: null }]);
        const denied = await request("/admin");
        expect(denied.status).toBe(302);
        expect(denied.headers.get("location")).toBe(base === "/" ? "/login" : "/journal/login");
        expect(denied.headers.get("cache-control")).toBe("no-store");
        expect(await denied.text()).not.toContain(fixtureAdminEmail);
        expect((await request("/api/admin/session")).status).toBe(401);

        const headers = await csrfHeaders();
        const challenge = await post("challenge", headers, { email: fixtureAdminEmail });
        expect(challenge.status).toBe(202);
        expect(await challenge.json()).toEqual({ accepted: true });
        expect(await readAdmin()).toEqual([{ email: fixtureAdminEmail, verified_at: null }]);

        const credentials = { email: fixtureAdminEmail, pin: fixtureAdminPin };
        const verified = await post("verify", headers, credentials);
        expect(verified.status).toBe(200);
        expect(await verified.json()).toEqual({ email: fixtureAdminEmail });
        expect(await readAdmin()).toEqual([{ email: fixtureAdminEmail, verified_at: 1_000 }]);

        const cookies = verified.headers.getSetCookie();
        expect(cookies).toHaveLength(1);
        const cookie = cookies[0]!;
        expect(cookie).toStartWith(`${adminSessionCookie}=`);
        expect(cookie).toMatch(/; HttpOnly/i);
        expect(cookie).toMatch(/; Secure/i);
        expect(cookie).toMatch(/; SameSite=Strict/i);
        expect(cookie).toContain(`Path=${base};`);
        const [sessionCookie] = cookie.split(";");
        const activeCookie = { cookie: sessionCookie! };
        const storedSessions = await inspection<{ token_hash: string }[]>`SELECT token_hash FROM admin_session`;
        expect(storedSessions).toHaveLength(1);
        expect(storedSessions[0]?.token_hash).toMatch(/^[0-9a-f]{64}$/);
        expect(sessionCookie).not.toContain(storedSessions[0]!.token_hash);
        const reused = await post("verify", headers, credentials);
        expect(reused.status).toBe(401);
        expect(reused.headers.getSetCookie()).toEqual([]);

        const page = await request("/admin", { headers: activeCookie });
        expect(page.status).toBe(200);
        expect(page.headers.get("cache-control")).toBe("no-store");
        expect(page.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
        const html = await page.text();
        expect(html).toContain("Admin dashboard");
        expect(html).toContain(fixtureAdminEmail);
        expect(html).not.toContain(fixtureAdminPin);
        expect(await (await request("/api/admin/session", { headers: activeCookie })).json()).toEqual({ email: fixtureAdminEmail });

        const anonymousLogout = await post("logout", { ...headers, cookie: `${headers.cookie}; ${sessionCookie}`, "x-csrf-token": "mismatch" });
        expect(anonymousLogout.status).toBe(403);
        expect((await request("/api/admin/session", { headers: activeCookie })).status).toBe(200);

        const logout = await post("logout", { ...headers, cookie: `${headers.cookie}; ${sessionCookie}` });
        expect(logout.status).toBe(204);
        expect(logout.headers.get("set-cookie")).toMatch(/; Max-Age=0/i);
        expect((await request("/api/admin/session", { headers: activeCookie })).status).toBe(401);
        expect((await request("/admin", { headers: activeCookie })).status).toBe(302);
        expect(await inspection`SELECT token_hash FROM admin_session`).toEqual([]);
      });
    });

    it("rejects foreign or missing Origin, missing CSRF, and unknown accounts without minting login state", async () => {
      await withAdminFixture(base, async ({ inspection, csrfHeaders, post }) => {
        const headers = await csrfHeaders();
        const { origin: _origin, ...noOrigin } = headers;
        for (const badHeaders of [
          { ...headers, origin: "https://unrelated.test" },
          noOrigin,
          { ...headers, "x-csrf-token": "" },
        ]) {
          const response = await post("challenge", badHeaders, { email: fixtureAdminEmail });
          expect(response.status).toBe(403);
          expect(response.headers.get("set-cookie")).toBeNull();
        }

        const unknown = "unknown@example.test";
        const response = await post("challenge", headers, { email: unknown });
        expect(response.status).toBe(202);
        expect(await response.json()).toEqual({ accepted: true });
        expect((await post("verify", headers, { email: unknown, pin: fixtureAdminPin })).status).toBe(401);
        expect(await inspection`SELECT * FROM challenge`).toEqual([]);
        expect(await inspection`SELECT * FROM admin_session`).toEqual([]);
      });
    });

    it("creates only one session when two requests submit the same valid challenge", async () => {
      await withAdminFixture(base, async ({ inspection, csrfHeaders, post }) => {
        const headers = await csrfHeaders();
        expect((await post("challenge", headers, { email: fixtureAdminEmail })).status).toBe(202);

        const credentials = { email: fixtureAdminEmail, pin: fixtureAdminPin };
        const responses = await Promise.all([
          post("verify", headers, credentials),
          post("verify", headers, credentials),
        ]);

        expect(responses.map(response => response.status).sort()).toEqual([200, 401]);
        expect(responses.flatMap(response => response.headers.getSetCookie())).toHaveLength(1);
        expect(await inspection`SELECT token_hash FROM admin_session`).toHaveLength(1);
      });
    });

    it("limits wrong PIN attempts and expires challenges and sessions against an injected clock", async () => {
      await withAdminFixture(base, async ({ advance, csrfHeaders, post, request }) => {
        const headers = await csrfHeaders();
        const address = { email: fixtureAdminEmail };
        const correct = { ...address, pin: fixtureAdminPin };
        expect((await post("verify", headers, correct)).status).toBe(401);
        await post("challenge", headers, address);
        for (const pin of ["111111", `${fixtureAdminPin}\n`, "333333"]) {
          expect((await post("verify", headers, { ...address, pin })).status).toBe(401);
        }
        await post("challenge", headers, address);
        expect((await post("verify", headers, correct)).status).toBe(401);

        advance(pinLifetimeMs);
        expect((await post("verify", headers, correct)).status).toBe(401);
        await post("challenge", headers, address);
        advance(pinLifetimeMs);
        expect((await post("verify", headers, correct)).status).toBe(401);
        await post("challenge", headers, address);
        const verified = await post("verify", headers, correct);
        expect(verified.status).toBe(200);

        const cookie = verified.headers.getSetCookie()[0]!.split(";")[0]!;
        expect((await request("/api/admin/session", { headers: { cookie } })).status).toBe(200);
        advance(sessionLifetimeMs);
        expect((await request("/api/admin/session", { headers: { cookie } })).status).toBe(401);
      });
    });
  });
}
