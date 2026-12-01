import { Yvee, Page } from "../../../src";

class AssetPage extends Page {
  override body() { return "SSR asset entry"; }
}

const app = new Yvee();
app.route("/")(AssetPage);
export const render = app.server();
