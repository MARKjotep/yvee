import { batch, Derived, State, StateHook, type IStateful } from '../../src';

type ScenarioSample = {
  elapsedMs: number;
  effectExecutions: number;
  domWrites: number;
};

type ScenarioResult = {
  scenario: string;
  warmup: ScenarioSample;
  measured: ScenarioSample[];
  effectExecutions: number;
  domWrites: number;
  expectedText: string;
};

const measuredRepetitions = 3;

function mountOutput(root: HTMLElement, id: string) {
  const output = document.createElement('output');
  output.dataset.reactiveBenchmark = id;
  root.append(output);
  return output;
}

async function measure(
  scenario: string,
  target: HTMLElement,
  prepare: () => Promise<void>,
  mutate: () => void,
  flush: () => Promise<unknown>,
  effectExecutions: () => number,
  expectedEffects: number,
  expectedText: string,
  validate = () => target.textContent === expectedText,
): Promise<ScenarioResult> {
  const execute = async (): Promise<ScenarioSample> => {
    const initialEffectExecutions = effectExecutions();
    let domWrites = 0;
    const observer = new MutationObserver(records => { domWrites += records.length; });
    observer.observe(target, { subtree: true, childList: true, characterData: true });
    const start = performance.now();
    mutate();
    await flush();
    const elapsedMs = performance.now() - start;
    await Promise.resolve();
    domWrites += observer.takeRecords().length;
    observer.disconnect();
    const sample = { elapsedMs, effectExecutions: effectExecutions() - initialEffectExecutions, domWrites };
    if (!validate()) throw new Error(`${scenario}: correctness check failed (expected ${expectedText})`);
    if (sample.effectExecutions !== expectedEffects || sample.domWrites !== expectedEffects) {
      throw new Error(`${scenario}: operation counts differ (effects ${sample.effectExecutions}, DOM writes ${sample.domWrites}, expected ${expectedEffects})`);
    }
    return sample;
  };

  // Setup/reset and correctness checks are excluded from timing. Keep one warm-up and all measured samples.
  await prepare();
  const warmup = await execute();
  const measured: ScenarioSample[] = [];
  for (let repetition = 0; repetition < measuredRepetitions; repetition++) {
    await prepare();
    measured.push(await execute());
  }
  return { scenario, warmup, measured, effectExecutions: expectedEffects, domWrites: expectedEffects, expectedText };
}

export async function runReactiveBenchmark() {
  const root = document.createElement('section');
  root.id = 'reactive-benchmark-root';
  document.body.append(root);
  const results: ScenarioResult[] = [];
  const stops: Array<() => void> = [];
  const derived: Array<{ dispose(): void }> = [];

  try {
    const single = State(0);
    const singleOutput = mountOutput(root, 'single');
    let singleEffects = 0;
    stops.push(await StateHook(value => { singleEffects++; singleOutput.textContent = String(value); }, [single]));
    results.push(await measure('single-value-update', singleOutput,
      async () => { single.value = 0; await single.flush(); },
      () => { single.value = 1; }, () => single.flush(), () => singleEffects, 1, '1'));

    const chainSource = State(0);
    let upstream: IStateful<number> = chainSource;
    for (let index = 0; index < 16; index++) {
      const next = await Derived([upstream], value => value + 1);
      derived.push(next);
      upstream = next;
    }
    const chainOutput = mountOutput(root, 'chain');
    let chainEffects = 0;
    stops.push(await StateHook(value => { chainEffects++; chainOutput.textContent = String(value); }, [upstream]));
    results.push(await measure('derived-chain-16', chainOutput,
      async () => { chainSource.value = 0; await chainSource.flush(); },
      () => { chainSource.value = 1; }, () => upstream.flush(), () => chainEffects, 1, '17'));

    const fanoutSource = State(0);
    const fanoutTarget = document.createElement('div');
    fanoutTarget.dataset.reactiveBenchmark = 'fanout';
    root.append(fanoutTarget);
    let fanoutEffects = 0;
    const fanoutStops: Array<() => void> = [];
    for (let index = 0; index < 128; index++) {
      const output = document.createElement('span');
      fanoutTarget.append(output);
      fanoutStops.push(await StateHook(value => { fanoutEffects++; output.textContent = String(value); }, [fanoutSource]));
    }
    stops.push(() => fanoutStops.forEach(stop => stop()));
    results.push(await measure('fan-out-128', fanoutTarget,
      async () => { fanoutSource.value = 0; await fanoutSource.flush(); },
      () => { fanoutSource.value = 1; }, () => fanoutSource.flush(), () => fanoutEffects, 128, '1'.repeat(128)));

    const batchSource = State(0);
    const batchOutput = mountOutput(root, 'batch');
    let batchEffects = 0;
    stops.push(await StateHook(value => { batchEffects++; batchOutput.textContent = String(value); }, [batchSource]));
    results.push(await measure('batch-32-writes-to-one-state', batchOutput,
      async () => { batchSource.value = 0; await batchSource.flush(); },
      () => { batch(() => { for (let index = 1; index <= 32; index++) batchSource.value = index; }); },
      () => batchSource.flush(), () => batchEffects, 1, '32'));

    const listTarget = document.createElement('ul');
    listTarget.dataset.reactiveBenchmark = 'large-list';
    root.append(listTarget);
    const listStates = Array.from({ length: 1000 }, (_, index) => State(`row-${index}`));
    let listEffects = 0;
    for (const [index, state] of listStates.entries()) {
      const row = document.createElement('li');
      row.textContent = state.value;
      listTarget.append(row);
      stops.push(await StateHook(value => { listEffects++; row.textContent = value; }, [state]));
    }
    const changed = listStates.slice(400, 600);
    const expectedLast = 'updated-599';
    const resetList = async () => {
      batch(() => changed.forEach((state, index) => { state.value = `row-${index + 400}`; }));
      await Promise.all(changed.map(state => state.flush()));
    };
    results.push(await measure('large-list-1000-update-200-rows', listTarget, resetList,
      () => { batch(() => changed.forEach((state, index) => { state.value = `updated-${index + 400}`; })); },
      () => Promise.all(changed.map(state => state.flush())), () => listEffects, 200, expectedLast,
      () => listTarget.children.length === 1000 && listTarget.children[400]?.textContent === 'updated-400' && listTarget.children[599]?.textContent === expectedLast));

    if (listTarget.children.length !== 1000 || listTarget.children[400]?.textContent !== 'updated-400') {
      throw new Error('large-list correctness check failed');
    }
    return {
      warmupCountPerScenario: 1,
      measuredRepetitions,
      outlierPolicy: 'Retain all measured samples; discard none. Report median and linearly interpolated IQR (Q3 minus Q1).',
      results,
    };
  } finally {
    stops.forEach(stop => stop());
    derived.forEach(value => value.dispose());
    root.remove();
  }
}

if (typeof window !== 'undefined') Object.assign(window, { runReactiveBenchmark });
