import {
  createGuard,
  csrf,
  json,
  Methods,
  Rossa,
  route,
  use,
  z,
  type ctx,
} from "rossa";
import { createAdminApp } from "./admin-app";
import {
  adminSessionCookie,
  sessionLifetimeMs,
  type AdminStore,
} from "./admin-store";

const noStore = { "cache-control": "no-store" };
const addressSchema = z.object({ email: z.string().min(1).max(254) });
const verifySchema = z.object({
  email: z.string().min(1).max(254),
  pin: z.string().min(1).max(16),
});

export function createAdminHost(
  base: string,
  store: AdminStore,
  client?: string,
) {
  const prefix = base === "/" ? "" : base;
  const render = createAdminApp(base).server();
  const auth = createGuard(
    async (context, next) => {
      const email = await store.sessionEmail(
        context.req.cookies.get(adminSessionCookie),
      );
      if (!email) {
        context.res.header(noStore);
        if (context.req.url.pathname === `${prefix}/admin`) {
          return context.res.redirect(`${prefix}/login`);
        }
        return context.res.null(401);
      }
      context.data.adminEmail = email;
      return next();
    },
    { id: "fixture-admin-session" },
  )();

  const sameOrigin = createGuard(
    async ({ req, res }, next) => {
      if (req.header("origin") !== req.url.origin)
        return res.header(noStore).null(403);
      return next();
    },
    { id: "fixture-admin-origin" },
  )();

  function sessionOptions(req: ctx["req"]) {
    return {
      path: prefix || "/",
      httpOnly: true,
      sameSite: "Strict" as const,
      secure: req.url.protocol === "https:",
    };
  }

  async function document({ req }: ctx, email?: string) {
    const nonce = crypto.randomUUID();
    const { html, status } = await render.withStatus({
      url: req.request.url,
      signal: req.request.signal,
      data: email ? { email } : {},
      nonce,
    });
    return new Response(html, {
      status,
      headers: {
        ...noStore,
        "content-type": "text/html; charset=utf-8",
        "content-security-policy": `default-src 'self'; script-src 'nonce-${nonce}'; frame-ancestors 'none'`,
      },
    });
  }

  @route("/login")
  class Login extends Methods {
    get(context: ctx) {
      return document(context);
    }
  }

  @route("/admin")
  @use(auth)
  class Dashboard extends Methods {
    get(context: ctx) {
      return document(context, context.data.adminEmail);
    }
  }

  @route("/admin-fixture.js")
  class Client extends Methods {
    get() {
      return new Response(client, {
        status: client === undefined ? 404 : 200,
        headers: { "content-type": "text/javascript; charset=utf-8" },
      });
    }
  }

  @route("/api/admin/csrf")
  class Token extends Methods {
    get(context: ctx) {
      const { token } = csrf.issue(context, {
        path: prefix || "/",
        sameSite: "Strict",
      });
      return context.res.header(noStore).json({ csrfToken: token });
    }
  }

  @route("/api/admin/challenge")
  @use(
    sameOrigin,
    csrf(undefined, { headers: noStore }),
    json(addressSchema, { maxSize: 1_024, headers: noStore }),
  )
  class Challenge extends Methods {
    async post({ body, res }: ctx) {
      const { email } = body as { email: string };
      await store.requestPin(email.trim().toLowerCase());
      return res.header(noStore).status(202).json({ accepted: true });
    }
  }

  @route("/api/admin/verify")
  @use(
    sameOrigin,
    csrf(undefined, { headers: noStore }),
    json(verifySchema, { maxSize: 1_024, headers: noStore }),
  )
  class Verify extends Methods {
    async post({ req, res, body }: ctx) {
      const input = body as { email: string; pin: string };
      const email = input.email.trim().toLowerCase();
      const token = await store.verifyPin(email, input.pin);
      res.header(noStore);
      if (!token) return res.error(401, "PIN verification failed.");

      return res
        .setCookie(adminSessionCookie, token, {
          ...sessionOptions(req),
          maxAge: sessionLifetimeMs / 1_000,
        })
        .json({ email });
    }
  }

  @route("/api/admin/session")
  @use(auth)
  class Session extends Methods {
    get({ data, res }: ctx) {
      return res.header(noStore).json({ email: data.adminEmail });
    }
  }

  @route("/api/admin/logout")
  @use(sameOrigin, csrf(undefined, { headers: noStore }), auth)
  class Logout extends Methods {
    async post({ req, res }: ctx) {
      const token = req.cookies.get(adminSessionCookie);
      if (token) await store.revoke(token);
      return res
        .header(noStore)
        .clearCookie(adminSessionCookie, sessionOptions(req))
        .null(204);
    }
  }

  const host = new Rossa({ basePath: prefix });
  host.register(
    Login,
    Dashboard,
    Client,
    Token,
    Challenge,
    Verify,
    Session,
    Logout,
  );
  return host;
}
