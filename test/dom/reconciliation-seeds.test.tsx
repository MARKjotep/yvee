import { describe, expect, it } from "bun:test";
import { State } from "@/core/state/stateful.core";
import { renderDom } from "@/dom/render/render.dom";
import { Idm } from "@/dom/render/idm.dom";
import { keyed } from "@/dom/render/keyed.dom";
import { planKeyedList } from "@/dom/render/keyed-plan.dom";
import { Wizard } from "@/dom/render/oz.dom";

const LIST_SEED = 0x51eed123;
const CONDITIONAL_SEED = 0x0c0ffee1;

function random(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 0x1_0000_0000;
  };
}

function context(seed: number, operation: number, action: string): string {
  return `seed=0x${seed.toString(16)} operation=${operation} action=${action}`;
}

class MountedElement extends EventTarget {
  isConnected = true;
  writes = 0;
  private html = "";
  readonly style = { setProperty: (_name: string, _value: string) => undefined };
  constructor(public id: string) { super(); }
  get innerHTML() { return this.html; }
  set innerHTML(value: string) { this.writes++; this.html = value; }
}

describe("seeded reconciliation sequences", () => {
  it("matches generated keyed list edits against an independent ordered-row evaluator", async () => {
    const seed = LIST_SEED;
    const nextRandom = random(seed);
    let nextId = 4;
    let actualRows = [0, 1, 2, 3];
    const source = State(actualRows.map(id => ({ id, text: `row-${id}` })));

    for (let step = 0; step < 36; step++) {
      const choice = Math.floor(nextRandom() * 4);
      let action: string;
      const previousRows = [...actualRows];
      if (choice === 0 && actualRows.length < 7) {
        const position = Math.floor(nextRandom() * (actualRows.length + 1));
        const id = nextId++;
        actualRows = [...actualRows.slice(0, position), id, ...actualRows.slice(position)];
        action = `insert ${id} at ${position}`;
      } else if (choice === 1 && actualRows.length > 0) {
        const position = Math.floor(nextRandom() * actualRows.length);
        const [removed] = actualRows.splice(position, 1);
        action = `delete ${removed} at ${position}`;
      } else if (choice === 2 && actualRows.length > 1) {
        const from = Math.floor(nextRandom() * actualRows.length);
        const to = Math.floor(nextRandom() * actualRows.length);
        const [moved] = actualRows.splice(from, 1);
        actualRows.splice(to, 0, moved!);
        action = `move ${moved} from ${from} to ${to}`;
      } else {
        action = "no-op";
      }

      // The reference model computes identity changes and a longest retained
      // increasing subsequence by exhaustive search, independently of planner.
      const previousSet = new Set(previousRows);
      const nextSet = new Set(actualRows);
      const retained = actualRows.filter(id => previousSet.has(id));
      const expectedAdded = actualRows.filter(id => !previousSet.has(id));
      const expectedRemoved = previousRows.filter(id => !nextSet.has(id));
      const previousPositions = new Map(previousRows.map((id, index) => [id, index]));
      const retainedPositions = retained.map(id => previousPositions.get(id)!);
      const expectedStationaryCount = longestIncreasingSubsequenceLength(retainedPositions);
      const expectedMovedCount = retained.length - expectedStationaryCount;
      const plan = planKeyedList(previousRows, actualRows);
      source.value = actualRows.map(id => ({ id, text: `row-${id}` }));
      await source.flush();

      try {
        const rendered = await renderDom(<ul>{keyed(source, {
          key: row => row.id,
          render: ({ item, index }) => <li>{item.value.text}@{index.value}</li>,
        })}</ul>, new Idm(`seeded-list-${step}`));
        const keyMarkers = [...rendered.ctx.matchAll(/data-yv-key="([^"]+)"/g)].map(match => match[1]);
        const rowTexts = [...rendered.ctx.matchAll(/<li[^>]*>(.*?)<\/li>/g)].map(match => match[1]);
        const expectedKeys = actualRows.map(id => `n${id}`);
        const expectedTexts = actualRows.map((id, index) => `row-${id}@${index}`);

        expect(keyMarkers).toEqual(expectedKeys);
        expect(rowTexts).toEqual(expectedTexts);
        expect(plan.nextOrder).toEqual(actualRows);
        expect(plan.matchedKeys).toEqual(retained);
        expect(plan.addedKeys).toEqual(expectedAdded);
        expect(plan.removedKeys).toEqual(expectedRemoved);
        expect(plan.stationaryIndices).toHaveLength(expectedStationaryCount);
        expect(actualRows.length - plan.stationaryIndices.length).toBe(expectedAdded.length + expectedMovedCount);
      } catch (error) {
        throw new Error(`Keyed reconciliation mismatch (${context(seed, step, action)}): ${String(error)}`, { cause: error });
      }
    }
  });

  it("keeps one mounted conditional binding current through branch changes and re-entry", async () => {
    const seed = CONDITIONAL_SEED;
    const nextRandom = random(seed);
    let active = false;
    const branch = State<JSX.Element>(<p>closed:0</p>);
    const branchVisits = { open: 0, closed: 0 };
    const elementNames = ["Element", "HTMLElement", "window", "document"] as const;
    const previousGlobals = new Map(elementNames.map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
    const elements = new Map<string, MountedElement>();
    const browserWindow = new EventTarget() as EventTarget & { requestAnimationFrame: (callback: FrameRequestCallback) => number };
    browserWindow.requestAnimationFrame = callback => setTimeout(() => callback(Date.now()), 0) as unknown as number;
    const browserDocument = new EventTarget() as EventTarget & { getElementById: (id: string) => MountedElement | null };
    browserDocument.getElementById = id => elements.get(id) ?? null;
    Object.assign(globalThis, { Element: MountedElement, HTMLElement: MountedElement, window: browserWindow, document: browserDocument });
    let mountedBindingIds: string[] = [];

    try {
      const rendered = await renderDom(<div>{branch}</div>, new Idm("seeded-conditional-mounted"));
      mountedBindingIds = rendered.oz.keys;
      const owner = new MountedElement(rendered.id!);
      elements.set(owner.id, owner);
      await Wizard.RPS(rendered.oz);

      for (let step = 0; step < 32; step++) {
        const toggle = nextRandom() < 0.68;
        if (toggle) {
          active = !active;
          const name = active ? "open" : "closed";
          branchVisits[name] = 0;
        }
        const branchName = active ? "open" : "closed";
        const text = `${branchName}:${branchVisits[branchName]}`;
        branch.value = <p>{text}</p>;
        await branch.flush();

        try {
          expect(elements.get(rendered.id!)).toBe(owner);
          expect(owner.innerHTML.replace(/ id="[^"]+"/, "")).toBe(`<p>${text}</p>`);
          branchVisits[branchName]++;
        } catch (error) {
          throw new Error(`Conditional reconciliation mismatch (${context(seed, step, toggle ? `toggle to ${branchName}` : `stay ${branchName}`)}): ${String(error)}`, { cause: error });
        }
      }
      expect(owner.writes).toBe(32);
    } finally {
      Wizard.reset(mountedBindingIds);
      for (const name of elementNames) {
        const descriptor = previousGlobals.get(name);
        if (descriptor) Object.defineProperty(globalThis, name, descriptor);
        else Reflect.deleteProperty(globalThis, name);
      }
    }
  });
});

function longestIncreasingSubsequenceLength(values: readonly number[]): number {
  let best = 0;
  for (let mask = 0; mask < 2 ** values.length; mask++) {
    const sequence = values.filter((_, index) => mask & (1 << index));
    if (sequence.every((value, index) => index === 0 || sequence[index - 1]! < value)) {
      best = Math.max(best, sequence.length);
    }
  }
  return best;
}
