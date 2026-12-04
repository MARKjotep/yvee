import { ServerYvee, Page, DOM, route } from "../../src/server";

@route("/")
class HomePage extends Page {
  override body() {
    return new DOM("main", {}, [
      new DOM("h1", {}, ["Platform home"]),
      new DOM("input", { id: "adopted" }, []),
      new DOM("a", { href: "/next" }, ["Next"]),
    ]);
  }
}

@route("/next")
class NextPage extends Page {
  override body() {
    return new DOM("main", {}, [
      new DOM("h1", {}, ["Platform next"]),
      new DOM("a", { href: "/" }, ["Home"]),
    ]);
  }
}

const clientBuild = await Bun.build({
  entrypoints: [`${import.meta.dir}/platform-client.tsx`],
  target: "browser",
  format: "esm",
});
if (!clientBuild.success) throw new AggregateError(clientBuild.logs, "Platform browser fixture build failed");
const serverApp = new ServerYvee({ id: "platform-fixture", client: "/platform-client.js" });
serverApp.register(HomePage, NextPage);
console.log(JSON.stringify({
  client: await clientBuild.outputs[0]!.text(),
  html: await serverApp.renderHTML("/"),
}));
