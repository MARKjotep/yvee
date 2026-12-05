// @docs-example source=docs/rendering.md fence=11 part=main
// @docs-example-body-start
import { Page, route } from "yvee";
import { app } from "./app";

app.head({ lang: "en" });

@route("/es")
class SpanishPage extends Page {
  override lang = "es";

  override head() {
    return <title>Bienvenido</title>;
  }
}
// @docs-example-body-end

void SpanishPage;
