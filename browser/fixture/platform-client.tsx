import { BrowserYvee, Page, route } from "../../src/browser";

@route("/")
class HomePage extends Page {
  override body() {
    return <main><h1>Platform home</h1><input id="adopted"/><a href="/next">Next</a></main>;
  }
}

@route("/next")
class NextPage extends Page {
  override body() { return <main><h1>Platform next</h1><a href="/">Home</a></main>; }
}

@route("/failure")
class FailurePage extends Page {
  override body() { return () => { throw new Error("platform transition failed"); }; }
}

const app = new BrowserYvee({ id: "platform-fixture", history: true });
app.register(HomePage, NextPage, FailurePage);
const initialAdopted = document.querySelector("#adopted");
const originalStop = await app.mount();
let stop = originalStop;
Object.assign(window, {
  initialAdopted,
  platform: {
    app,
    remount: async () => { stop = await app.mount(); },
    stop: () => stop(),
    stopOld: () => originalStop(),
  },
});
