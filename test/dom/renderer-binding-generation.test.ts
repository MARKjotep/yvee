import { expect, it } from "bun:test";
import { Stateful } from "@/core/state/stateful.core";
import { CATT } from "@/dom/render/cat.dom";
import { OZ } from "@/dom/render/oz.dom";

class RootElement extends EventTarget {
  readonly nodeType = 1;
  readonly childNodes: Node[] = [];
  isConnected = true;
  readonly attributes = new Map<string, string>();
  constructor(readonly id: string) { super(); }
  matches(selector: string) { return selector.includes(`[id="${this.id}"]`); }
  querySelectorAll() { return []; }
  contains(node: unknown) { return node === this; }
  getAttribute(name: string) { return name === "id" ? this.id : this.attributes.get(name) ?? null; }
  setAttribute(name: string, value: string) { this.attributes.set(name, value); }
}

it("acquires exact rooted registrations and pauses, resumes, and retires a generation", async () => {
  const state = new Stateful("first");
  const root = new RootElement("managed-root");
  const writes: string[] = [];
  let clicks = 0;
  const catt = new CATT("managed-root");
  catt.id = root.id;
  const callback = function (this: RootElement, value: string) {
    writes.push(`${this.id}:${value}`);
  };
  catt.addBinding({
    source: state, callback, phase: "update", nodeKey: root.id,
    setup: async () => () => {}, setupIdentity: {},
  });
  catt.events.set("click", () => { clicks++; });
  const oz = new OZ().set(catt);
  const generation = oz.bindRendererGeneration(root as never);
  await generation.ready;
  state.value = "second";
  await state.flush();
  expect(writes).toEqual(["managed-root:second"]);

  generation.pause();
  generation.pause();
  state.value = "parked";
  root.dispatchEvent(new Event("click"));
  await state.flush();
  expect(writes).toEqual(["managed-root:second"]);
  expect(clicks).toBe(0);

  generation.resume();
  generation.resume();
  await state.flush();
  expect(writes).toEqual(["managed-root:second", "managed-root:parked"]);
  root.dispatchEvent(new Event("click"));
  expect(clicks).toBe(1);
  generation.retire();
  generation.retire();
  state.value = "retired";
  root.dispatchEvent(new Event("click"));
  await state.flush();
  expect(writes).toEqual(["managed-root:second", "managed-root:parked"]);
  expect(clicks).toBe(1);
});

it("drains every callback cleanup when one cleanup fails", async () => {
  const root = new RootElement("cleanup-failure-root");
  let secondCleanup = 0;
  const catt = new CATT(root.id);
  catt.id = root.id;
  catt.events.set("ready", () => () => { throw new Error("ready cleanup failed"); });
  catt.events.set("element", () => () => { secondCleanup++; });
  const generation = new OZ().set(catt).bindRendererGeneration(root as never);
  await generation.ready;
  expect(() => generation.retire()).toThrow(AggregateError);
  expect(secondCleanup).toBe(1);
  generation.retire();
  expect(secondCleanup).toBe(1);
});

it("observes a ready rejection that settles after retirement", async () => {
  const root = new RootElement("late-reject-root");
  let rejectReady!: (error: Error) => void;
  const ready = new Promise<never>((_resolve, reject) => { rejectReady = reject; });
  const catt = new CATT(root.id);
  catt.id = root.id;
  catt.events.set("ready", () => ready);
  const generation = new OZ().set(catt).bindRendererGeneration(root as never);
  await Promise.resolve();
  generation.retire();
  rejectReady(new Error("late ready failure"));
  await generation.ready;
  await Promise.resolve();
});

it("observes a late element-hook rejection after the generation has been retired", async () => {
  const root = new RootElement("late-element-reject-root");
  let rejectElement!: (error: Error) => void;
  let elementStarted = false;
  const elementReady = new Promise<never>((_resolve, reject) => { rejectElement = reject; });
  const catt = new CATT(root.id);
  catt.id = root.id;
  catt.events.set("element", () => { elementStarted = true; return elementReady; });
  const generation = new OZ().set(catt).bindRendererGeneration(root as never);
  while (!elementStarted) await Promise.resolve();
  generation.retire();
  rejectElement(new Error("late element failure"));
  await generation.ready;
  await Promise.resolve();
});

it("runs a loaded watch's initial callback at setup and subsequent callbacks at loaded dispatch", async () => {
  const state = new Stateful("first");
  const root = new RootElement("loaded-watch-root");
  const seen: string[] = [];
  const catt = new CATT(root.id);
  catt.id = root.id;
  catt.events.set("state", () => [value => { seen.push(value); }, [state], true, true]);
  const generation = new OZ().set(catt).bindRendererGeneration(root as never);
  await generation.ready;
  expect(seen).toEqual(["first"]);
  state.value = "second";
  await state.flush();
  expect(seen).toEqual(["first", "second"]);
  generation.retire();
});

it("runs cleanup returned by a ready hook after its generation is retired", async () => {
  const root = new RootElement("late-ready-root");
  let resolveReady!: (cleanup: () => void) => void;
  let cleaned = 0;
  const ready = new Promise<() => void>(resolve => { resolveReady = resolve; });
  const catt = new CATT(root.id);
  catt.id = root.id;
  catt.events.set("ready", () => ready);
  const generation = new OZ().set(catt).bindRendererGeneration(root as never);
  await Promise.resolve();
  generation.retire();
  resolveReady(() => { cleaned++; });
  await generation.ready;
  await Promise.resolve();
  expect(cleaned).toBe(1);
});

it("keeps identical node keys isolated between two captured roots", async () => {
  const state = new Stateful(0);
  const roots = [new RootElement("shared-key"), new RootElement("shared-key")];
  const seen: string[] = [];
  const generations = roots.map((root, index) => {
    const catt = new CATT(root.id);
    catt.id = root.id;
    catt.addBinding({
      source: state,
      callback: function () { seen.push(`${index}:${this === root}`); },
      phase: "update", nodeKey: root.id, setup: async () => () => {}, setupIdentity: {},
    });
    return new OZ().set(catt).bindRendererGeneration(root as never);
  });
  await Promise.all(generations.map(generation => generation.ready));
  state.value = 1;
  await state.flush();
  expect(seen).toEqual(["0:true", "1:true"]);
  generations[0]!.pause();
  state.value = 2;
  await state.flush();
  expect(seen).toEqual(["0:true", "1:true", "1:true"]);
  generations.forEach(generation => generation.retire());
});
