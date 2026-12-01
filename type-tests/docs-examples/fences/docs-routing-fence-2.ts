// @docs-example source=docs/routing.md fence=2 part=main
import { Page, Yvee } from "yvee";
class HomePage extends Page {}
class AboutPage extends Page {}
// @docs-example-body-start
const app = new Yvee({ base: "/my-project/", history: true });
app.register(HomePage, AboutPage);
// @docs-example-body-end

export {};
