// @docs-example source=docs/routing.md fence=5 part=main
// @docs-example-body-start
import { Page, createGuard, dom, route, use } from "yvee";

const signedIn = createGuard(() => () => ({ kind: "allow" as const }));

@route("/account")
@use(signedIn())
class AccountPage extends Page {
  override body() {
    return <main><h1>Account</h1></main>;
  }
}
// @docs-example-body-end

export {};
