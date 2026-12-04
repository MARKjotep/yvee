// @docs-example source=docs/routing.md fence=15 part=main
// @docs-example-body-start
import { defineRoute, Page, Yvee } from "yvee";

const accountRoute = defineRoute("/accounts/:account_id");
class AccountPage extends Page {}

const app = new Yvee();
app.route(accountRoute.path)(AccountPage);
const accountUrl = accountRoute.to({ account_id: 42 });
// @docs-example-body-end

void accountUrl;
