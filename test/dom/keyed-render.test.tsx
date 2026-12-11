import { describe, expect, it } from "bun:test";
import { State } from "@/core/state/stateful.core";
import { Stateful } from "@/core/state/stateful.core";
import { dom, renderDom } from "@/dom/dom.dom";
import { Idm } from "@/dom/render/idm.dom";
import { renderDomWithBudget } from "@/dom/render/render.dom";
import { keyed } from "@/dom/render/keyed.dom";
import { DOM } from "@/dom/render/node.dom";

describe("keyed rendering", () => {
  it("renders deterministic, typed row markers in the authored list element", async () => {
    const items = State([{ id: 1, text: "one" }, { id: "1", text: "string one" }]);
    const rendered = await renderDom(
      <ul>{keyed(items, {
        key: item => item.id,
        render: ({ item }) => <li>{item.value.text}</li>,
      })}</ul>,
      new Idm("keyed-ssr"),
    );

    expect(rendered.ctx).toBe(
      '<ul data-yv-keyed="keyed-ssr-1">' +
      '<li data-yv-key="n1" data-yv-row="keyed-ssr-1-r0">one</li>' +
      '<li data-yv-key="s0031" data-yv-row="keyed-ssr-1-r1">string one</li></ul>',
    );
  });

  it("rejects mixed direct children, fragment roots, and reserved marker overrides", async () => {
    const items = State(["a"]);
    const list = keyed(items, { key: item => item, render: ({ item }) => <li>{item.value}</li> });
    await expect(renderDom(<ul>{[list, "extra"]}</ul>)).rejects.toThrow(/only direct child/);
    await expect(renderDom(await dom("", {}, list))).rejects.toThrow(/requires a non-void/);
    await expect(renderDom(<ul data-yv-keyed="owned">{list}</ul>)).rejects.toThrow(/reserved/);
    await expect(renderDom(<ul>{keyed(items, { key: item => item, render: () => <li data-yv-key="app">x</li> })}</ul>)).rejects.toThrow(/reserved/);
  });

  it("rejects duplicate keys before invoking any row factory", async () => {
    const items = State(["same", "same"]);
    let renders = 0;
    const view = <ul>{keyed(items, {
      key: item => item,
      render: () => { renders++; return <li>row</li>; },
    })}</ul>;

    await expect(renderDom(view)).rejects.toThrow(/Duplicate/);
    expect(renders).toBe(0);
  });

  it("waits for an asynchronous initial row factory before completing SSR", async () => {
    let markStarted!: () => void;
    const started = new Promise<void>(resolve => { markStarted = resolve; });
    let releaseFactory!: (node: DOM) => void;
    const factoryGate = new Promise<DOM>(resolve => { releaseFactory = resolve; });
    const renderedPromise = renderDom(<ul>{keyed(State(["first"]), {
      key: item => item,
      render: () => {
        markStarted();
        return factoryGate;
      },
    })}</ul>);
    let settled = false;
    void renderedPromise.then(() => { settled = true; }, () => { settled = true; });

    await started;
    await Promise.resolve();
    expect(settled).toBe(false);

    releaseFactory(new DOM("li", {}, ["resolved row"]));
    const rendered = await renderedPromise;
    expect(rendered.ctx).toContain("resolved row");
    expect(settled).toBe(true);
  });

  it("restarts initial async row rendering from the latest live snapshot", async () => {
    const items = State(["old"]);
    let calls = 0;
    const view = <ul>{keyed(items, {
      key: item => item,
      async render({ item }) {
        calls++;
        if (calls === 1) { await Promise.resolve(); items.value = ["new"]; }
        if (calls > 3) throw new Error("Initial snapshot did not converge");
        return <li>{item.value}</li>;
      },
    })}</ul>;
    const result = await renderDom(view);
    expect(result.ctx).toContain(">new</li>");
    expect(result.ctx).not.toContain(">old</li>");
    expect(calls).toBe(2);
  });

  it("keeps a proposed transactional snapshot even if the live source changes", async () => {
    const items = State(["live"]);
    let calls = 0;
    const view = <ul>{keyed(items, {
      key: item => item,
      async render({ item }) {
        calls++;
        await Promise.resolve();
        items.value = ["later"];
        return <li>{item.value}</li>;
      },
    })}</ul>;
    const result = await renderDomWithBudget(view, new Idm(), undefined, undefined, new Map([[items, ["proposed"]]]));
    expect(result.ctx).toContain(">proposed</li>");
    expect(result.ctx).not.toContain(">later</li>");
    expect(calls).toBe(1);
  });

  it("rejects a source changed to a non-array while an initial row awaits", async () => {
    const items = State<readonly string[]>(["old"]);
    const view = <ul>{keyed(items, {
      key: item => item,
      async render({ item }) {
        await Promise.resolve();
        (items as unknown as { value: unknown }).value = null;
        return <li>{item.value}</li>;
      },
    })}</ul>;
    await expect(renderDom(view)).rejects.toThrow("keyed() source value must be an array.");
  });

  it("renders nested keyed owners and valid table rows without wrapper elements", async () => {
    const outer = State(["outer"]);
    const inner = State(["inner"]);
    const rendered = await renderDom(<ul>{keyed(outer, {
      key: value => value,
      render: ({ item }) => <li>{item.value}<ul>{keyed(inner, {
        key: value => value,
        render: ({ item: nested }) => <li>{nested.value}</li>,
      })}</ul></li>,
    })}</ul>);
    expect(rendered.ctx).toContain('<li data-yv-key="s006f0075007400650072"');
    expect(rendered.ctx).toContain('<ul data-yv-keyed=');
    expect(rendered.ctx).toContain('<li data-yv-key="s0069006e006e00650072"');

    const table = await renderDom(<table><tbody>{keyed(State([1]), {
      key: value => value,
      render: ({ item }) => <tr><td>{item.value}</td></tr>,
    })}</tbody></table>);
    expect(table.ctx).toContain("<tbody data-yv-keyed=");
    expect(table.ctx).toContain('<tr data-yv-key="n1"');
    expect(table.ctx).not.toContain("<div");
  });

  it("marks only the keyed row root when nested reactive content is rendered", async () => {
    const rendered = await renderDom(<ul>{keyed(State(["row"]), {
      key: item => item,
      render: ({ item, index }) => <li>{item}{index}</li>,
    })}</ul>, new Idm("keyed-row-scope"));

    expect((rendered.ctx.match(/data-yv-row=/g) ?? [])).toHaveLength(1);
    expect(rendered.ctx).toMatch(/<li[^>]*data-yv-row="keyed-row-scope-1-r0"/);
  });

  it("keeps the scoped owner marker when a keyed row already has reactive attributes", async () => {
    const title = State("row title");
    const rendered = await renderDom(<ul>{keyed(State(["row"]), {
      key: item => item,
      render: () => <li title={title}>row</li>,
    })}</ul>, new Idm("keyed-reactive-attribute"));

    expect(rendered.ctx).toContain('title="row title"');
    expect((rendered.ctx.match(/data-yv-node=/g) ?? [])).toHaveLength(1);
    expect(rendered.ctx).toContain('data-yv-row="keyed-reactive-attribute-1-r0"');
  });

  it("keeps authored HTML IDs alongside generated scoped owner markers", async () => {
    const title = State("row title");
    const rendered = await renderDom(<ul>{keyed(State(["row"]), {
      key: item => item,
      render: () => <li id="authored-row" title={title}>row</li>,
    })}</ul>, new Idm("keyed-authored-reactive-attribute"));

    expect(rendered.ctx).toContain('id="authored-row"');
    expect(rendered.ctx).toContain('title="row title"');
    expect((rendered.ctx.match(/data-yv-node=/g) ?? [])).toHaveLength(1);
    expect(rendered.ctx).toContain('data-yv-row="keyed-authored-reactive-attribute-1-r0"');
  });

  it("keeps a scoped state binding on its captured node when authored IDs collide or are reused", async () => {
    const source = new Stateful(0);
    const firstRoot = Object.assign(new EventTarget(), { id: "shared", isConnected: true });
    const keyedParent = Object.assign(new EventTarget(), { id: "shared", isConnected: true });
    const replacement = Object.assign(new EventTarget(), { id: "shared", isConnected: true });
    const seen: Array<{ target: unknown; value: number }> = [];
    const owner = {};
    const stop = source.callScoped(keyedParent as unknown as HTMLElement, owner, function (value) {
      seen.push({ target: this, value });
    });

    source.value = 1;
    await source.flush();
    expect(seen).toEqual([{ target: keyedParent, value: 1 }]);
    expect(firstRoot.id).toBe(replacement.id);

    keyedParent.isConnected = false;
    source.value = 2;
    await source.flush();
    expect(seen).toHaveLength(1);
    stop();
  });
});
