import { Page, requestForm, route, Yvee } from "../../../src/yvee";
import { State } from "../../../src/index";

type AdminData = { email?: string };

function isAdminData(value: unknown): value is Required<AdminData> {
  return typeof value === "object" && value !== null && "email" in value && typeof value.email === "string";
}

export function createAdminApp(base: string) {
  const prefix = base === "/" ? "" : base;
  const login = `${prefix}/login`;
  const dashboard = `${prefix}/admin`;
  const api = `${prefix}/api/admin`;
  const csrf = { endpoint: `${api}/csrf` };
  const app = new Yvee<AdminData>({ id: "rossa-admin-fixture", base, client: `${prefix}/admin-fixture.js` });

  @route("/login")
  class LoginPage extends Page<AdminData> {
    override body() {
      const result = State("");
      return (
        <main>
          <h1>Admin sign in</h1>
          <p>Local test fixture. No email is sent.</p>
          <form on={{ async submit(event) {
            event.preventDefault();
            const form = event.currentTarget;
            if (!(form instanceof HTMLFormElement)) return;
            const email = new FormData(form).get("email");
            const response = await requestForm(`${api}/challenge`, { data: { email }, csrf });
            result.value = response.ok ? "Enter your six-digit test PIN." : "Could not start verification.";
          } }}>
            <label>Admin email <input name="email" type="email" autocomplete="username" required /></label>
            <button type="submit">Request PIN</button>
          </form>
          <form on={{ async submit(event) {
            event.preventDefault();
            const form = event.currentTarget;
            if (!(form instanceof HTMLFormElement)) return;
            const fields = new FormData(form);
            const response = await requestForm(`${api}/verify`, {
              data: { email: fields.get("email"), pin: fields.get("pin") },
              csrf,
              validate: isAdminData,
            });
            if (response.ok) {
              app.history.replace(dashboard);
              return;
            }
            result.value = "PIN verification failed.";
          } }}>
            <label>Verify email <input name="email" type="email" autocomplete="username" required /></label>
            <label>Six-digit PIN <input name="pin" autocomplete="one-time-code" pattern="[0-9]{6}" required /></label>
            <button type="submit">Sign in</button>
          </form>
          <p id="admin-login-status" role="status">{result}</p>
          <a href={dashboard}>Open dashboard</a>
        </main>
      );
    }
  }

  @route("/admin")
  class DashboardPage extends Page<AdminData> {
    override body() {
      const result = State("");
      return (
        <main>
          <h1>Admin dashboard</h1>
          <p>Verified admin: <strong>{this.data.email ?? ""}</strong></p>
          <button type="button" on={{ async click() {
            const response = await requestForm(`${api}/logout`, { csrf });
            if (response.ok) {
              location.replace(login);
              return;
            }
            result.value = "Could not sign out.";
          } }}>Sign out</button>
          <p role="status">{result}</p>
        </main>
      );
    }
  }

  app.use(async ({ page, server, data, signal }) => {
    if (!(page instanceof DashboardPage)) return { kind: "allow" };
    if (server && data.email) return { kind: "allow" };
    if (!server) {
      const response = await requestForm(`${api}/session`, {
        method: "GET", signal, cache: "no-store", validate: isAdminData,
      });
      if (response.ok && response.data) {
        data.email = response.data.email;
        return { kind: "allow" };
      }
      // Stay on the sign-in view when navigating there without a session.
      // A denied hydration of an already delivered dashboard opens sign-in.
      if (!data.email) return { kind: "stop" };
    }
    return { kind: "redirect", to: login, replace: true };
  });
  app.register(LoginPage, DashboardPage);
  return app;
}
