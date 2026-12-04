import { describe, expect, it } from "bun:test";
import { ServerOutputLimitError as RootOutputLimitError } from "../../src";
import { ServerOutputLimitError as ServerOutputLimitErrorExport, ServerYvee } from "../../src/server";
import { Page, Yvee } from "../../src/yvee";
import { State } from "../../src/core/state/stateful.core";
import { keyed } from "../../src/dom/render/keyed.dom";
import { jsx } from "../../src/yvee/jsx-runtime";

const bytes = (html: string) => new TextEncoder().encode(html).byteLength;

async function rejectsAtOneByteBelow(
  app: Yvee<any> | ServerYvee<any>,
  request: { url: string; data?: Record<string, unknown>; nonce?: string } = { url: "/" },
) {
  const baseline = await app.server()(request);
  const maxOutputBytes = bytes(baseline) - 1;
  await expect(app.server({ maxOutputBytes })(request)).rejects.toMatchObject({
    name: "ServerOutputLimitError",
    maxOutputBytes,
  });
  return { baseline, maxOutputBytes };
}

describe("SSR output byte limit public contract", () => {
  it("exports one error constructor from the root and server entry", () => {
    expect(ServerOutputLimitErrorExport).toBe(RootOutputLimitError);
    const error = new RootOutputLimitError(17);
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("ServerOutputLimitError");
    expect(error.maxOutputBytes).toBe(17);
    expect(Object.getOwnPropertyDescriptor(error, "maxOutputBytes")?.writable).toBe(false);
  });

  it("validates configuration before any request factory work for both app classes", () => {
    for (const app of [new Yvee(), new ServerYvee()]) {
      let work = 0;
      for (const maxOutputBytes of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1]) {
        expect(() => app.server({ maxOutputBytes, dataFactory: () => { work++; return {}; } })).toThrow(RangeError);
      }
      expect(work).toBe(0);
    }
  });

  it("preserves default output and enforces an inclusive complete-document threshold", async () => {
    class Home extends Page { override body() { return <p>ordinary output</p>; } }
    const app = new Yvee({ id: "byte-root" }); app.route("/")(Home);
    const ordinary = await app.server()({ url: "/" });
    expect(await app.server({ maxOutputBytes: bytes(ordinary) })({ url: "/" })).toBe(ordinary);
    await expect(app.server({ maxOutputBytes: bytes(ordinary) - 1 })({ url: "/" }))
      .rejects.toBeInstanceOf(RootOutputLimitError);

    const serverApp = new ServerYvee({ id: "server-byte-root" }); serverApp.route("/")(Home);
    const serverOrdinary = await serverApp.server()({ url: "/" });
    expect(await serverApp.server({ maxOutputBytes: bytes(serverOrdinary) })({ url: "/" })).toBe(serverOrdinary);
    await expect(serverApp.server({ maxOutputBytes: bytes(serverOrdinary) - 1 })({ url: "/" }))
      .rejects.toBeInstanceOf(RootOutputLimitError);
  });

  it("applies the same bound to callable and withStatus results, including error markers", async () => {
    class Missing extends Page { override status = 404; override body() { return <p>missing</p>; } }
    const app = new Yvee({ id: "status-root" }); app.error(404, Missing);
    const render = app.server({ maxOutputBytes: 1 });
    await expect(render({ url: "/absent" })).rejects.toBeInstanceOf(RootOutputLimitError);
    await expect(render.withStatus({ url: "/absent" })).rejects.toBeInstanceOf(RootOutputLimitError);
    const uncapped = await app.server().withStatus({ url: "/absent" });
    expect(uncapped.status).toBe(404);
    expect(uncapped.html).toContain('data-error="404"');
  });

  it("counts UTF-8 across adjacent text fragments, escaping, and stateful/keyed output", async () => {
    class UnicodePage extends Page {
      state = State("<&>");
      override body() {
        const halves = ["\ud83d", "\ude00"];
        return <><section title={this.state.value}>{halves}</section><ul>{keyed(State(["one", "two"]), {
          key: item => item,
          render: ({ item }) => <b>{item.value}</b>,
        })}</ul></>;
      }
    }
    const app = new Yvee({ id: "unicode-root" }); app.route("/")(UnicodePage);
    const html = await app.server()({ url: "/" });
    const threshold = bytes(html);
    expect(await app.server({ maxOutputBytes: threshold })({ url: "/" })).toBe(html);
    await expect(app.server({ maxOutputBytes: threshold - 1 })({ url: "/" })).rejects.toMatchObject({ maxOutputBytes: threshold - 1 });
    expect(html).toContain("😀");
    expect(html).toContain("&lt;&amp;&gt;");
    expect(html).toContain("data-yv-key=");
  });

  it("bounds escaped attribute expansion before retaining an oversized value", async () => {
    class EscapedAttributePage extends Page {
      override body() { return <div title={"&".repeat(100_000)}>bounded</div>; }
    }
    const app = new Yvee(); app.route("/")(EscapedAttributePage);
    await expect(app.server({ maxOutputBytes: 256 })({ url: "/" }))
      .rejects.toMatchObject({ name: "ServerOutputLimitError", maxOutputBytes: 256 });
  });

  it("preserves uncapped callback evaluation order for function-valued attributes", async () => {
    let calls = 0;
    class FunctionAttributePage extends Page {
      override body() {
        return jsx("div", {
          title: () => String(++calls),
          "data-x": () => String(++calls),
        });
      }
    }
    const app = new Yvee(); app.route("/")(FunctionAttributePage);
    calls = 0;
    const uncapped = await app.server()({ url: "/" });
    expect(uncapped).toContain('<div title="2" data-x="4">');
    calls = 0;
    const capped = await app.server({ maxOutputBytes: 10_000 })({ url: "/" });
    expect(capped).toBe(uncapped);
  });

  it("snapshots mutable array results before later attribute callbacks run", async () => {
    let list: string[] = [];
    class MutableAttributePage extends Page {
      override body() {
        list = ["a"];
        return jsx("div", {
          title: () => list,
          "data-x": () => { list.push("b"); return "x"; },
        });
      }
    }
    const app = new Yvee(); app.route("/")(MutableAttributePage);
    const uncapped = await app.server()({ url: "/" });
    expect(uncapped).toContain('<div title="a" data-x="x">');
    const capped = await app.server({ maxOutputBytes: 10_000 })({ url: "/" });
    expect(capped).toBe(uncapped);
    expect(capped).toContain('<div title="a" data-x="x">');
  });

  it("snapshots plain-object callback results before later attribute callbacks run", async () => {
    let value: Record<string, number> = {};
    class MutableObjectAttributePage extends Page {
      override body() {
        value = { a: 1 };
        return jsx("div", {
          title: () => value,
          "data-x": () => { value.b = 2; return "x"; },
        });
      }
    }
    const app = new Yvee(); app.route("/")(MutableObjectAttributePage);
    const uncapped = await app.server()({ url: "/" });
    const capped = await app.server({ maxOutputBytes: 10_000 })({ url: "/" });
    expect(capped).toBe(uncapped);
    expect(capped).not.toContain("&quot;b&quot;");
  });

  it("preserves function-valued nested style attribute output under a cap", async () => {
    let calls = 0;
    class FunctionStylePage extends Page {
      override body() { return jsx("div", { style: { backgroundColor: () => (++calls, "red") } }); }
    }
    const app = new Yvee(); app.route("/")(FunctionStylePage);
    calls = 0;
    const uncapped = await app.server()({ url: "/" });
    calls = 0;
    const capped = await app.server({ maxOutputBytes: 10_000 })({ url: "/" });
    expect(capped).toBe(uncapped);
    expect(calls).toBe(1);
  });

  it("counts raw text assembled across children without changing its trust validation", async () => {
    class RawPage extends Page {
      override body() { return <><script>{"const emoji = '🌞';"}{"const ready = true;"}</script><p>ok</p></>; }
    }
    const app = new Yvee({ id: "raw-root" }); app.route("/")(RawPage);
    const html = await app.server()({ url: "/" });
    const threshold = bytes(html);
    expect(await app.server({ maxOutputBytes: threshold })({ url: "/" })).toBe(html);
    await expect(app.server({ maxOutputBytes: threshold - 1 })({ url: "/" })).rejects.toBeInstanceOf(RootOutputLimitError);
  });

  it("counts style property syntax at the complete document boundary", async () => {
    class StyledPage extends Page {
      override body() { return <div style={{ color: "red" }}>x</div>; }
    }
    const app = new Yvee({ id: "style-byte-root" }); app.route("/")(StyledPage);
    const html = await app.server()({ url: "/" });
    const actualBytes = bytes(html);
    expect(html).toContain('style="color:red;"');
    expect(bytes(await app.server({ maxOutputBytes: actualBytes })({ url: "/" }))).toBe(actualBytes);
    await expect(app.server({ maxOutputBytes: actualBytes - 1 })({ url: "/" }))
      .rejects.toMatchObject({ name: "ServerOutputLimitError", maxOutputBytes: actualBytes - 1 });
  });

  it("does not join surrogate halves across separate attributes", async () => {
    class AttributeSurrogatesPage extends Page {
      override body() { return <div title={"\ud83d"} lang={"\ude00"}>x</div>; }
    }
    const app = new Yvee({ id: "attribute-surrogate-root" }); app.route("/")(AttributeSurrogatesPage);
    const html = await app.server()({ url: "/" });
    const actualBytes = bytes(html);
    expect(html).toContain('title="\ud83d" lang="\ude00"');
    expect(bytes(await app.server({ maxOutputBytes: actualBytes })({ url: "/" }))).toBe(actualBytes);
    await expect(app.server({ maxOutputBytes: actualBytes - 1 })({ url: "/" }))
      .rejects.toMatchObject({ name: "ServerOutputLimitError", maxOutputBytes: actualBytes - 1 });
  });

  it("counts nested opening markup before child text surrogate boundaries", async () => {
    class NestedSurrogatesPage extends Page {
      override body() { return <div>{["\ud83d", <b>{"\ude00"}</b>]}</div>; }
    }
    const app = new Yvee({ id: "nested-surrogate-root" }); app.route("/")(NestedSurrogatesPage);
    const html = await app.server()({ url: "/" });
    const actualBytes = bytes(html);
    expect(html).toContain("\ud83d<b>\ude00</b>");
    expect(bytes(await app.server({ maxOutputBytes: actualBytes })({ url: "/" }))).toBe(actualBytes);
    await expect(app.server({ maxOutputBytes: actualBytes - 1 })({ url: "/" }))
      .rejects.toMatchObject({ name: "ServerOutputLimitError", maxOutputBytes: actualBytes - 1 });
  });

  it("counts configured head, TSX head, nonce, and selected bootstrap in the shared request budget", async () => {
    class HeadPage extends Page {
      override head() { return { elements: [<meta name="tsx-head" content="雪🌿&" />] }; }
      override body() { return <p>body</p>; }
    }
    const app = new Yvee({ id: "head-root" }); app.route("/")(HeadPage);
    app.head({ title: "configured <head>🌎", meta: [{ name: "configured", content: "雪" }] });
    const request = { url: "/", nonce: "nonce<&", data: { value: "bootstrap🌱" } };
    const full = await app.server()(request);
    expect(full).toContain("configured &lt;head&gt;🌎");
    expect(full).toContain('name="tsx-head"');
    expect(full).toContain('nonce="nonce&lt;&amp;"');
    expect(full).toContain("bootstrap🌱");
    const fullBytes = bytes(full);
    expect(await app.server({ maxOutputBytes: fullBytes })(request)).toBe(full);
    await expect(app.server({ maxOutputBytes: fullBytes - 1 })(request)).rejects.toMatchObject({ maxOutputBytes: fullBytes - 1 });
    await rejectsAtOneByteBelow(app, request);
  });

  it("keeps native JSON fallback for serialization TypeErrors but treats a serialized overflow as terminal", async () => {
    const fallbackApp = new Yvee().server({ dataFactory: () => ({ service: () => "server-only" }) });
    const fallback = await fallbackApp({ url: "/", data: { visible: "fallback" } });
    expect(fallback).toContain('"visible":"fallback"');
    expect(fallback).not.toContain("server-only");

    let calls = 0;
    const largePayload = "雪".repeat(1000);
    const capped = new Yvee().server({ maxOutputBytes: 256, dataFactory: () => { calls++; return { payload: largePayload }; } });
    await expect(capped({ url: "/", data: { small: true } })).rejects.toBeInstanceOf(RootOutputLimitError);
    expect(calls).toBe(1);
  });

  it("isolates budgets for overlapping requests and lets an oversized branch reject", async () => {
    let release!: () => void;
    let started!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const entered = new Promise<void>(resolve => { started = resolve; });
    class ParallelPage extends Page {
      override async body() {
        if (this.data.kind === "large") { started(); await gate; return <p>{"界".repeat(200)}</p>; }
        return <p>small</p>;
      }
    }
    const app = new Yvee({ id: "parallel-root" }); app.route("/")(ParallelPage);
    const smallHTML = await app.server()({ url: "/", data: { kind: "small" } });
    const bounded = app.server({ maxOutputBytes: bytes(smallHTML) });
    const large = bounded({ url: "/", data: { kind: "large" } });
    await entered;
    const small = await bounded({ url: "/", data: { kind: "small" } });
    release();
    await expect(large).rejects.toBeInstanceOf(RootOutputLimitError);
    expect(small).toBe(smallHTML);
  });

  it("settles started keyed work before LIFO disposal and aggregates cleanup failures", async () => {
    let release!: () => void;
    let started!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const entered = new Promise<void>(resolve => { started = resolve; });
    const order: string[] = [];
    class Rows extends Page { override body() { return <ul>{keyed(State(["slow", "large"]), {
      key: item => item,
      render: ({ item }) => item.value === "slow" ? (started(), gate.then(() => <li>done</li>)) : <li>{"x".repeat(1000)}</li>,
    })}</ul>; } }
    const app = new Yvee(); app.route("/")(Rows);
    const render = app.server({ maxOutputBytes: 256, dataFactory: ({ onDispose }) => {
      onDispose(() => { order.push("first"); });
      onDispose(() => { order.push("second"); throw new Error("cleanup failed"); });
      return {};
    } });
    const work = render({ url: "/" });
    await entered;
    await Promise.resolve();
    expect(order).toEqual([]);
    release();
    try { await work; throw new Error("expected bounded render failure"); }
    catch (error) {
      expect(error).toBeInstanceOf(AggregateError);
      const aggregate = error as AggregateError;
      expect(aggregate.errors[0]).toBeInstanceOf(RootOutputLimitError);
      expect((aggregate.errors[1] as Error).message).toBe("cleanup failed");
    }
    expect(order).toEqual(["second", "first"]);
  });

  it("rejects a pre-aborted render with abort first when cleanup also fails", async () => {
    const controller = new AbortController();
    let disposed = false;
    const render = new Yvee().server({ dataFactory: ({ onDispose }) => {
      onDispose(() => { disposed = true; throw new Error("cleanup failed"); });
      controller.abort(new Error("request aborted"));
      return {};
    } });
    try { await render({ url: "/", signal: controller.signal }); throw new Error("expected abort"); }
    catch (error) {
      expect(error).toBeInstanceOf(AggregateError);
      expect((error as AggregateError).errors.map((item: Error) => item.message)).toEqual(["request aborted", "cleanup failed"]);
    }
    expect(disposed).toBe(true);
  });

  it("rejects an oversized early child before invoking a later sentinel", async () => {
    let sentinel = 0;
    class EarlyPage extends Page { override body() { return <>{"z".repeat(2000)}{() => { sentinel++; return <span>later</span>; }}</>; } }
    const app = new Yvee(); app.route("/")(EarlyPage);
    await expect(app.server({ maxOutputBytes: 256 })({ url: "/" })).rejects.toBeInstanceOf(RootOutputLimitError);
    expect(sentinel).toBe(0);
  });

  it("stops child traversal as soon as a child observes request abort", async () => {
    const controller = new AbortController();
    let sentinel = false;
    class AbortDuringBodyPage extends Page {
      override body() {
        return <div>{[
          () => { controller.abort("stop"); return "x"; },
          () => { sentinel = true; return "y"; },
        ]}</div>;
      }
    }
    const app = new Yvee(); app.route("/")(AbortDuringBodyPage);
    await expect(app.server()({ url: "/", signal: controller.signal })).rejects.toBe("stop");
    expect(sentinel).toBe(false);
  });

  it("stops head element traversal before rendering a later sibling after abort", async () => {
    const controller = new AbortController();
    let sentinel = false;
    class AbortDuringHeadPage extends Page {
      override head() {
        return { elements: [
          jsx("div", { children: () => { controller.abort("head-stop"); return "x"; } }),
          jsx("span", { children: () => { sentinel = true; return "y"; } }),
        ] };
      }
    }
    const app = new Yvee(); app.route("/")(AbortDuringHeadPage);
    await expect(app.server()({ url: "/", signal: controller.signal })).rejects.toBe("head-stop");
    expect(sentinel).toBe(false);
  });

  it("stops keyed initial rows after abort and waits for the started row before cleanup", async () => {
    const controller = new AbortController();
    let release!: () => void;
    let started!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const entered = new Promise<void>(resolve => { started = resolve; });
    let laterRow = false;
    let disposed = false;
    class AbortDuringKeyedPage extends Page {
      override body() {
        return <ul>{keyed(State([1, 2]), {
          key: item => item,
          render: ({ item }) => {
            if (item.value === 1) {
              controller.abort("keyed-stop");
              started();
              return gate.then(() => jsx("li", { children: "started" }));
            }
            laterRow = true;
            return jsx("li", { children: "later" });
          },
        })}</ul>;
      }
    }
    const app = new Yvee(); app.route("/")(AbortDuringKeyedPage);
    const render = app.server({ dataFactory: ({ onDispose }) => {
      onDispose(() => { disposed = true; });
      return {};
    } });
    const work = render({ url: "/", signal: controller.signal });
    await entered;
    await Promise.resolve();
    expect(laterRow).toBe(false);
    expect(disposed).toBe(false);
    release();
    await expect(work).rejects.toBe("keyed-stop");
    expect(laterRow).toBe(false);
    expect(disposed).toBe(true);
  });
});
