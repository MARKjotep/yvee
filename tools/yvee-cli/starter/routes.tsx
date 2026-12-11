import { Page, State, route } from "yvee/browser";
declare const __YVEE_BASE__: string;
export const base = __YVEE_BASE__, appId = "yvee-starter";
const link = (path: string) => (base === "/" ? "" : base) + path;
export class Home extends Page {
  override body() {
    return <main class="starter"><h1>Yvee starter</h1><p>A Bun server and a hydrated Yvee app.</p><a href={link("/deep/item")}>Open the example</a></main>;
  }
}
route("/")(Home);
export class Deep extends Page {
  counter = State(0);
  override body() {
    return <main class="starter"><h1>Deep link</h1><button on={{ click: () => { this.counter.value++; } }}>Count: {this.counter}</button><a href={link("/lazy")}>Lazy route</a></main>;
  }
}
route("/deep/item")(Deep);
export class Lazy extends Page { override body() { return import("./lazy-view"); } }
route("/lazy")(Lazy);
