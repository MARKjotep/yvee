import { expect, it } from "bun:test";
import { Stateful } from "@/core/state/stateful.core";
import { resolveElementInRoot } from "@/core/util/element.core";
import { dom } from "@/dom/render/node.dom";
import { renderDom } from "@/dom/render/render.dom";
import { processCTXStateful } from "@/dom/render/ctx.dom";
import { Idm } from "@/dom/render/idm.dom";
import { keyed } from "@/dom/render/keyed.dom";

it("preserves exact binding sources, callbacks, phases, node keys, and setup identities through nested plans", async () => {
  const state = new Stateful("initial");
  const rendered = await renderDom(
    await dom("section", {}, await dom("div", { title: state }, state)),
    Idm.fromId("binding-root-0"),
  );

  const plans = rendered.oz.bindings.filter(plan => plan.source === state);
  expect(plans).toHaveLength(2);
  expect(plans.map(plan => plan.phase)).toEqual(["update", "update"]);
  expect(plans.map(plan => plan.nodeKey)).toEqual(["binding-root-1", "binding-root-1"]);
  expect(plans[0]!.callback).not.toBe(plans[1]!.callback);
  expect(plans[0]!.setupIdentity).not.toBe(plans[1]!.setupIdentity);
  expect(plans.every(plan => typeof plan.setup === "function")).toBe(true);
});

it("passes an explicit proposed value through nested DOM and reactive attributes", async () => {
  const state = new Stateful("before");
  const tree = await dom("div", { title: state }, await dom("span", {}, state));
  const { ctx } = await processCTXStateful(tree, "proposed-root-0", undefined, new Map([[state, "after"]]));
  expect(ctx).toContain('title="after"');
  expect(ctx).toContain("><span id=");
  expect(ctx).toContain(">after</span>");
  expect(state.value).toBe("before");
});

it("keys reactive attributes by the element's rendered explicit id", async () => {
  const state = new Stateful("initial");
  const rendered = await renderDom(await dom("input", { id: "profile-name", value: state }, []), Idm.fromId("explicit-id-root-0"));
  const plan = rendered.oz.bindings.find(binding => binding.source === state)!;
  expect(rendered.ctx).toContain('id="profile-name"');
  expect(plan.nodeKey).toBe("profile-name");
  expect(() => rendered.oz.partitionByContentTarget({
    nodeType: 1,
    matches: (selector: string) => selector.includes('[id="profile-name"]'),
    querySelectorAll: () => [],
  } as never)).not.toThrow();
});

it("keys a reactive content writer by its explicitly identified host", async () => {
  const state = new Stateful("initial");
  const rendered = await renderDom(await dom("section", { id: "route-content" }, state), Idm.fromId("explicit-content-root-0"));
  const plan = rendered.oz.bindings.find(binding => binding.source === state && binding.contentTarget)!;
  expect(rendered.ctx).toContain('id="route-content"');
  expect(plan.nodeKey).toBe("route-content");
  expect(plan.contentTarget?.id).toBe("route-content");
});

it("resolves root and descendant markers in the captured root and rejects ambiguity", () => {
  const child = {
    nodeType: 1,
    matches: (selector: string) => selector.includes('[data-yv-node="child"]'),
    querySelectorAll: () => [],
    contains: () => false,
    getAttribute: (name: string) => name === "data-yv-node" ? "child" : null,
  };
  const root = {
    nodeType: 1,
    matches: (selector: string) => selector.includes('[data-yv-node="root"]'),
    querySelectorAll: (selector: string) => selector.includes('"child"') ? [child] : [],
    contains: (element: unknown) => element === child,
    getAttribute: (name: string) => name === "data-yv-node" ? "root" : null,
  };
  expect(resolveElementInRoot(root as never, "root")).toBe(root);
  expect(resolveElementInRoot(root as never, "child")).toBe(child);
  const duplicate = { ...child };
  expect(() => resolveElementInRoot({ ...root, querySelectorAll: () => [child, duplicate] } as never, "child")).toThrow(/duplicated/);
  expect(() => resolveElementInRoot(root as never, "absent")).toThrow(/missing/);
});

it("preserves a keyed list source as an exact managed binding plan", async () => {
  const source = new Stateful(["first"]);
  const rendered = await renderDom(await dom("ul", {}, keyed(source, {
    key: item => item,
    render: ({ item }) => dom("li", {}, item.value),
  })), Idm.fromId("keyed-plan-0"));
  const plan = rendered.oz.bindings.find(binding => binding.source === source);
  expect(plan?.phase).toBe("update");
  expect(plan?.nodeKey).toBe("keyed-plan-1");
  expect(typeof plan?.callback).toBe("function");
  expect(typeof plan?.setup).toBe("function");
});
