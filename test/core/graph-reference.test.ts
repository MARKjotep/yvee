import { expect, it } from "bun:test";
import { Derived, State, StateHook, batch } from "../../src";
import type { DerivedValue } from "../../src/core/state/derived.core";

type Term = { source: number; coefficient: number } | { node: number; coefficient: number };
type Equation = { bias: number; terms: Term[] };

function random(seed: number) {
  let value = seed >>> 0;
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value;
  };
}

function evaluateReference(sources: number[], equations: Equation[]) {
  const values: number[] = [];
  for (const equation of equations) {
    let value = equation.bias;
    for (const term of equation.terms) {
      value += term.coefficient * ("source" in term ? sources[term.source]! : values[term.node]!);
    }
    values.push(value);
  }
  return values;
}

it("matches a seeded acyclic graph against an independent topological evaluator", async () => {
  const seed = 0x13_087;
  const next = random(seed);
  const sourceCount = 12;
  const nodeCount = 72;
  const rounds = 36;
  const sources = Array.from({ length: sourceCount }, (_, index) => State(index - 5));
  const equations: Equation[] = [];
  const nodes: Awaited<ReturnType<typeof Derived<[number], number>>>[] = [];
  let observer: Awaited<ReturnType<typeof Derived<[number], number>>> | undefined;

  try {
    for (let index = 0; index < nodeCount; index++) {
      const termCount = 1 + next() % 3;
      const terms: Term[] = [];
      const dependencies: (typeof sources)[number][] = [];
      for (let termIndex = 0; termIndex < termCount; termIndex++) {
        const sourceTerm = index === 0 || next() % 3 === 0;
        const coefficient = 1 + next() % 3;
        if (sourceTerm) {
          const source = next() % sourceCount;
          terms.push({ source, coefficient });
          dependencies.push(sources[source]!);
        } else {
          const node = next() % index;
          terms.push({ node, coefficient });
          dependencies.push(nodes[node]!);
        }
      }
      const bias = (next() % 11) - 5;
      equations.push({ bias, terms });
      nodes.push(await Derived(dependencies, (...values) =>
        bias + terms.reduce((sum, term, termIndex) => sum + term.coefficient * values[termIndex]!, 0)));
    }

    // Depend directly on every node so one flush observes the whole DAG, including
    // nodes that the seeded edges did not happen to connect to the final node.
    observer = await Derived(nodes, (...values) => values.reduce((sum, value) => sum + value, 0));

    for (let round = 0; round < rounds; round++) {
      batch(() => {
        const editCount = 1 + next() % 6;
        for (let edit = 0; edit < editCount; edit++) {
          const source = next() % sourceCount;
          sources[source]!.value = (next() % 101) - 50;
        }
      });
      await observer.flush();
      const expected = evaluateReference(sources.map(source => source.value), equations);
      expect(nodes.map(node => node.value), `seed ${seed}, round ${round}, ${nodeCount} nodes`)
        .toEqual(expected);
      expect(observer.value).toBe(expected.reduce((sum, value) => sum + value, 0));
    }
  } finally {
    observer?.dispose();
    for (const node of nodes) node.dispose();
  }
});

it("keeps a long chain and high fan-out coherent, then stops work after disposal", async () => {
  const chainLength = 160;
  const fanoutCount = 96;
  const source = State(1);
  const chain: Awaited<ReturnType<typeof Derived<[number], number>>>[] = [];
  const fanout: Awaited<ReturnType<typeof Derived<[number], number>>>[] = [];
  const calculations = Array.from({ length: chainLength + fanoutCount }, () => 0);
  const seen: number[] = [];
  let stop: (() => void) | undefined;

  try {
    let previous: typeof source | (typeof chain)[number] = source;
    for (let index = 0; index < chainLength; index++) {
      const calculationIndex = index;
      const derived: DerivedValue<number> = await Derived([previous], value => {
        calculations[calculationIndex]!++;
        return value + 1;
      });
      chain.push(derived);
      previous = derived;
    }
    const terminal = chain[chain.length - 1]!;
    fanout.push(...await Promise.all(Array.from({ length: fanoutCount }, (_, index) =>
      Derived([terminal], value => {
        calculations[chainLength + index]!++;
        return value * (index + 1);
      }))));
    stop = await StateHook<[number]>(value => { seen.push(value); }, [terminal]);

    batch(() => {
      source.value = 2;
      source.value = 3;
      source.value = 4;
    });
    await Promise.all(fanout.map(node => node.flush()));
    expect(chain[0]!.value).toBe(5);
    expect(terminal.value).toBe(4 + chainLength);
    expect(fanout.map(node => node.value)).toEqual(
      Array.from({ length: fanoutCount }, (_, index) => (4 + chainLength) * (index + 1)),
    );
    expect(seen).toEqual([4 + chainLength]);

    stop();
    stop = undefined;
    for (const node of fanout) node.dispose();
    for (const node of chain) node.dispose();
    const countsAfterDispose = [...calculations];
    const notificationsAfterDispose = [...seen];

    batch(() => {
      for (let value = 5; value <= 24; value++) source.value = value;
    });
    await source.flush();
    await Promise.all(fanout.map(node => node.flush()));
    expect(calculations).toEqual(countsAfterDispose);
    expect(seen).toEqual(notificationsAfterDispose);
    expect(terminal.value).toBe(4 + chainLength);
  } finally {
    stop?.();
    for (const node of fanout) node.dispose();
    for (const node of chain) node.dispose();
  }
});
