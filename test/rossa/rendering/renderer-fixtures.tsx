import { Methods, Rossa, route as httpRoute, type ctx } from "rossa";
import { Page, route as pageRoute, Yvee, type PageFetchContext } from "../../../src/yvee";

export interface FixtureState {
  disposed: string[];
  fetches: string[];
  hostAborts?: string[];
  rendererAborts?: string[];
  hold?: { started: () => void; wait: Promise<void> };
}

export function makeRenderer(base: "/" | "/journal", state: FixtureState) {
  class HandoffPage extends Page<Record<string, unknown>> {
    override fetch({ data, params, signal }: PageFetchContext<Record<string, unknown>>) {
      const id = String(data.requestId);
      state.fetches.push(id);
      if (params.kind === "failure") throw new Response("fetch failed", { status: 422 });
      if (params.kind === "aborted" && state.hold) {
        state.hold.started();
        return Promise.race([
          state.hold.wait.then(() => ({ requestId: id })),
          new Promise<never>((_resolve, reject) => {
            signal.addEventListener("abort", () => {
              state.rendererAborts?.push(id);
              reject(signal.reason);
            }, { once: true });
          }),
        ]);
      }
      return { requestId: id, visitor: data.visitor };
    }

    override body() {
      return <main data-request={String(this.data.requestId)}>{String(this.data.requestId)}:{String(this.data.visitor ?? "")}</main>;
    }
  }
  pageRoute("/handoff/:kind")(HandoffPage);
  const yvee = new Yvee({ base, history: false });
  yvee.register(HandoffPage);
  yvee.register(pageRoute("/target")(class TargetPage extends Page {
    override body() { return <main data-page="target">target-page</main>; }
  }));
  yvee.register(pageRoute("/denied")(class DeniedPage extends Page {
    override body() { return <main>must-not-render</main>; }
  }));
  yvee.register(pageRoute("/redirect")(class RedirectPage extends Page {
    override body() { return <main>redirect-source</main>; }
  }));
  yvee.use(({ url }) => {
    if (url.path.endsWith("/denied")) return { kind: "stop" };
    if (url.path.endsWith("/redirect")) return { kind: "redirect", to: base === "/" ? "/target" : "/journal/target" };
    return { kind: "allow" };
  });

  const render = yvee.server({ dataFactory: ({ url, onDispose }) => {
    const requestUrl = new URL(String(url), "https://fixture.test");
    const requestId = requestUrl.searchParams.get("id") ?? "none";
    onDispose(() => { state.disposed.push(requestId); });
    return { requestId, visitor: requestUrl.searchParams.get("visitor") ?? "guest" };
  } });

  class RenderPage extends Methods {
    async get({ req }: ctx) {
      req.request.signal.addEventListener("abort", () => state.hostAborts?.push(new URL(req.request.url).searchParams.get("id") ?? "none"), { once: true });
      const { html, status } = await render.withStatus({ url: req.request.url, signal: req.request.signal });
      return new Response(html, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
    }
  }
  @httpRoute("/handoff/:kind")
  class HandoffRoute extends RenderPage {}
  @httpRoute("/target")
  class TargetRoute extends RenderPage {}
  @httpRoute("/denied")
  class DeniedRoute extends RenderPage {}
  @httpRoute("/redirect")
  class RedirectRoute extends RenderPage {}
  @httpRoute("/unknown")
  class UnknownRoute extends RenderPage {}
  const host = new Rossa({ basePath: base === "/" ? "" : base });
  host.register(HandoffRoute, TargetRoute, DeniedRoute, RedirectRoute, UnknownRoute);
  return { render, host };
}
