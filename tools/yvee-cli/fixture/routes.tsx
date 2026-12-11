import { Page, State, route } from "yvee/browser";
import deepStylesheetHref from "./deep.css";
declare const __YVEE_BASE__: string;
export const base: string = __YVEE_BASE__;
export const appId = "yvee-cli-proof";
export class Deep extends Page {
  count = State(0);
  override head() { return { link: [{ rel: "stylesheet", href: deepStylesheetHref }] }; }
  override body() {
    return <main class="proof"><h1>Deep link</h1><button on={{ click: () => { this.count.value++; } }}>Count: {this.count}</button><a href={(base === "/" ? "" : base) + "/lazy"}>Lazy route</a></main>;
  }
}
route("/deep/item")(Deep);
export class Lazy extends Page { override body() { return import("./lazy-view"); } }
route("/lazy")(Lazy);
