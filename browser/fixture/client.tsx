import { createApp, metrics, counter, reactiveText, reactiveURL, stateErrors, largeItems, replaceLargeItems, largeFineRows, replaceFineItem, attributeEditable, attributeValue, attributeChecked, styleBackground, styleAccent, refTarget, refBranch, preferenceTheme, leaveControl } from './app';
import { IndexedDatabase, Schema, t, local, session } from '../../src';
import { runReactiveBenchmark } from './reactive-benchmark';
import { DOM } from '../../src/dom/render/node.dom';
import { Page, Yvee } from '../../src';
import { applyHead, type StagedHeadCleanup } from '../../src/yvee/rendering/head/browser';
import { State } from '../../src/core/state/stateful.core';
import { renderDom } from '../../src/dom/render/render.dom';
import { createManagedRouteBodyOwner } from '../../src/dom/render/ctx.dom';
import { RouteView } from '../../src/yvee/client/runtime/view';
import { RouteHistory } from '../../src/yvee/client/runtime/history';
import { toURL } from '../../src/yvee/routing/path';
import { keyed } from '../../src/dom/render/keyed.dom';
import { OZ } from '../../src/dom/render/oz.dom';
import { YveeClient } from '../../src/yvee/client/runtime/client';

const historyDisabled = new URLSearchParams(location.search).has('history-disabled');
const deployedBase = location.pathname === '/portal' || location.pathname.startsWith('/portal/') ? '/portal' : '/';
const app = createApp(undefined, !historyDisabled, deployedBase === '/' ? '/client.js' : '/portal/client.js', deployedBase);
const analyticsEvents: unknown[] = [];
let analyticsMode: 'ok' | 'throw' | 'reject' = 'ok';
let analyticsPair: {
  first: ReturnType<typeof createApp>;
  second: ReturnType<typeof createApp>;
  firstEvents: unknown[];
  secondEvents: unknown[];
  stopFirst: () => void;
  stopSecond: () => void;
  firstRoot: HTMLDivElement;
  secondRoot: HTMLDivElement;
} | undefined;
app.analytics(event => {
  analyticsEvents.push(event);
  if (analyticsMode === 'throw') throw new Error('fixture analytics callback failed');
  if (analyticsMode === 'reject') return Promise.reject(new Error('fixture analytics callback rejected'));
});
const original = document.querySelector('button');
if (location.search.includes('mismatch')) original?.setAttribute('data-mismatch', 'yes');
const nonce = document.querySelector<HTMLScriptElement>("script[src='/client.js']")?.nonce;
async function waitForDocumentLanguage(expected: string | null) {
  for (let attempt = 0; attempt < 500; attempt++) {
    if (document.documentElement.getAttribute('lang') === expected) return;
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  throw new Error(`Document language did not settle to ${String(expected)}.`);
}
let dispose = () => {};
const fixture = {
  leaveControl,
  async privateRouteFault(failure: 'adoption' | 'resume') {
    const host = document.createElement('div'); document.body.append(host);
    const source = State('old');
    const body = State<unknown[]>([new DOM('p', { title: source }, ['old'])]);
    const plan = await renderDom(new DOM('main', {}, [new DOM('article', {}, [body]), new DOM('aside', {}, [body])]));
    host.innerHTML = plan.ctx;
    const owner = createManagedRouteBodyOwner(host);
    const initial = owner.bindInitial(plan.oz, new AbortController().signal);
    await initial.ready; initial.resume();
    const registrations = (source as unknown as { rendererStates: Map<object, unknown> }).rendererStates;
    const previousHandles = [...registrations.keys()];
    const previousNodes = [...host.querySelectorAll('p')];
    const view = new RouteView({ id: `fault-${failure}`, root: body, isCurrent: () => true });
    view.setMountRoot(host); view.setBodyOwner(owner);
    const oldHead = view.stage({ elements: [new DOM('meta', { name: `old-${failure}`, content: source }, [])] }, 0);
    await oldHead.ready; await oldHead.activate(); view.active = oldHead;
    const oldHeadNode = document.querySelector(`meta[name="old-${failure}"]`);
    const headRegistrations = (source as unknown as { states: Map<string, Map<string, unknown>> }).states;
    const oldHeadHandles = [...headRegistrations].flatMap(([id, entries]) => [...entries].map(([key, callback]) => ({ id, key, callback })));
    const nextHead = view.stage({ elements: [new DOM('meta', { name: `new-${failure}`, content: 'candidate' }, [])] }, 1);
    await nextHead.ready;
    let retired = 0;
    let adopted = 0;
    let resumed = 0;
    let candidateCleanup = 0;
    let candidateDelivery = 0;
    let receipts = 0;
    const candidateState = State('candidate');
    let injected = false;
    const inject = () => {
      if (injected) return;
      injected = true;
      host.querySelectorAll('[data-fault-candidate]').forEach(node => node.dispatchEvent(new Event('click')));
      candidateState.value = 'missed';
    };
    const original = OZ.prototype.bindRendererGeneration;
    OZ.prototype.bindRendererGeneration = function (...args) {
      const generation = original.apply(this, args);
      if (args[0] === document.head) return generation;
      const adopt = generation.adopt; const resume = generation.resume; const retire = generation.retire;
      generation.adopt = () => { if (++adopted === 2 && failure === 'adoption') { inject(); throw new Error('injected adoption'); } adopt(); };
      generation.resume = () => { if (++resumed === 2 && failure === 'resume') { inject(); throw new Error('injected resume'); } resume(); };
      generation.retire = () => { retired++; retire(); };
      return generation;
    };
    try {
      await view.commit([new DOM('p', { 'data-fault-candidate': '', on: {
        click() { candidateDelivery++; },
        state() { return [() => { candidateDelivery++; }, [candidateState]]; },
        ready() { return () => { candidateCleanup++; }; },
      } }, ['candidate'])], nextHead, 1, () => { receipts++; });
      throw new Error('Expected injected fault.');
    } catch (error) {
      if (!String(error).includes(`injected ${failure}`)) throw error;
    } finally { OZ.prototype.bindRendererGeneration = original; }
    await candidateState.flush();
    source.value = 'updated'; await source.flush();
    const result = {
      sameNodes: previousNodes.every((node, index) => host.querySelectorAll('p')[index] === node),
      sameHandles: previousHandles.length > 0 && previousHandles.length === registrations.size && previousHandles.every(handle => registrations.has(handle)),
      sameHead: document.querySelector(`meta[name="old-${failure}"]`) === oldHeadNode,
      sameHeadHandles: oldHeadHandles.length > 0 && oldHeadHandles.every(({ id, key, callback }) => headRegistrations.get(id)?.get(key) === callback),
      titles: previousNodes.map(node => node.getAttribute('title')),
      headContent: oldHeadNode?.getAttribute('content'), retired, candidateCleanup, candidateDelivery, receipts,
    };
    view.reset(); owner.retire(); oldHead(); nextHead(); host.remove();
    return result;
  },
  async privateRouteAcceptance(cancel: boolean, replace = false, failAfterCommit = false) {
    const host = document.createElement('div');
    document.body.append(host);
    let oldCleanup = 0;
    const body = State<unknown[]>([new DOM('p', { id: 'accept-old', on: { ready() { return () => { oldCleanup++; if (failAfterCommit) throw new Error('old cleanup failure'); }; } } }, ['old'])]);
    const source = State('initial');
    const urlState = State(toURL(location.href));
    const rows = State([{ id: 1 }]);
    const observed: string[] = [];
    const reentries: string[] = [];
    const errors: string[] = [];
    const plan = await renderDom(new DOM('main', {}, [body]));
    host.innerHTML = plan.ctx;
    const owner = createManagedRouteBodyOwner(host);
    const initial = owner.bindInitial(plan.oz, new AbortController().signal);
    await initial.ready; initial.resume();
    const view = new RouteView({ id: 'private-acceptance', root: body, isCurrent: () => true, onAfterCommitError: error => { errors.push(String(error)); } });
    view.setMountRoot(host); view.setBodyOwner(owner);
    const intentURL = State(toURL('/intent-start'));
    const intentClient = new YveeClient({ id: 'private-intent', base: '/', useHistory: false, root: body, url: intentURL } as never);
    const intentInternals = intentClient as unknown as { view: RouteView; mounted: boolean; currentURL: ReturnType<typeof toURL> };
    intentInternals.view = view;
    intentInternals.mounted = true;
    intentInternals.currentURL = toURL(location.href);
    const navigate = intentClient.navigate.bind(intentClient);
    intentClient.navigate = (...args) => {
      reentries.push(`${urlState.value.path}:${host.querySelector('button') ? 'candidate' : 'old'}`);
      navigate(...args);
    };
    const head = view.stage({ elements: [new DOM('meta', { name: 'private-accept-head', content: source, on: { docclick() { observed.push('head'); } } }, [])] }, 1);
    await head.ready;
    const candidate = [new DOM('div', {}, [
      new DOM('button', { id: 'accept-candidate', title: source, on: { click() { observed.push('node'); }, docclick() { observed.push('document'); }, winclick() { observed.push('window'); } } }, ['candidate']),
      new DOM('ul', {}, [keyed(rows, { key: item => item.id, render: () => new DOM('li', { title: source, on: { click() { observed.push('row'); } } }, ['row']) })]),
    ])];
    const originalAddress = location.href;
    const originalState = history.state;
    const navigation = (window as unknown as { navigation?: EventTarget }).navigation;
    const prevent = (event: Event) => event.preventDefault();
    const reenter = () => { intentClient.navigate('/intent-next'); };
    let receipts = 0;
    const routeHistory = new RouteHistory({ id: 'private-test', enabled: true, currentURL: () => toURL(originalAddress) });
    const accept = routeHistory.prepareAcceptance(toURL('/private-accepted'), undefined, replace);
    navigation?.addEventListener('navigate', reenter);
    if (cancel) {
      if (!navigation) throw new Error('Navigation API is unavailable.');
      navigation.addEventListener('navigate', prevent);
    }
    try {
      await view.commit(candidate, head, 1, undefined, () => true, () => {
        host.querySelector('button')?.dispatchEvent(new Event('click'));
        host.querySelector('li')?.dispatchEvent(new Event('click'));
        document.dispatchEvent(new Event('click'));
        window.dispatchEvent(new Event('click'));
        source.value = 'latest';
        accept();
      }, { urlState, url: toURL('/private-accepted'), page: 'candidate', afterCommit: () => { receipts++; if (failAfterCommit) throw new Error('receipt failure'); } });
    } catch (error) {
      if (!cancel) throw error;
    } finally { navigation?.removeEventListener('navigate', reenter); if (cancel) navigation?.removeEventListener('navigate', prevent); }
    await source.flush();
    const beforeFresh = [...observed];
    const button = host.querySelector('button');
    button?.dispatchEvent(new Event('click'));
    const row = host.querySelector('li');
    row?.dispatchEvent(new Event('click'));
    document.dispatchEvent(new Event('click'));
    window.dispatchEvent(new Event('click'));
    const result = { beforeFresh, observed: [...observed], reentries, errors, oldCleanup, intentURL: intentURL.value.path, title: button?.getAttribute('title'), rowTitle: row?.getAttribute('title'), headContent: document.querySelector('meta[name="private-accept-head"]')?.getAttribute('content'), old: !!host.querySelector('#accept-old'), url: location.pathname, stateURL: urlState.value.path, page: view.routeSnapshot?.page, receipts };
    view.reset(); owner.retire(); head(); host.remove();
    history.replaceState(originalState, '', originalAddress);
    return result;
  },
  storage: { IndexedDatabase, Schema, t, local, session },
  app, metrics, counter, reactiveText, reactiveURL, stateErrors, largeItems, replaceLargeItems, largeFineRows, replaceFineItem,
  analyticsEvents,
  analyticsGuardEvents: [] as string[],
  routeErrors: [] as string[],
  setAnalyticsMode(mode: 'ok' | 'throw' | 'reject') { analyticsMode = mode; },
  configureAnalyticsRegions() {
    app.use(({ url, page }) => {
      if (url.path !== '/regions') return;
      page.regionParam = 'tab';
      page.defaultRegion = 'left';
      page.regions = {
        left: async () => ({ default: ({ page: regionPage }) => {
          regionPage.regionResources.defer(() => {});
          return 'left region';
        }, head: { css: '/style/region-left.css' } }),
        headOnly: async () => ({ default: ({ page: regionPage }) => regionPage.regionContent.value, head: { css: '/style/region-head-only.css' } }),
        right: async () => ({ default: ({ page: regionPage }) => {
          regionPage.regionResources.defer(() => {});
          return 'right region';
        }, head: { css: '/style/region-right.css' } }),
        broken: async () => ({ default: ({ page: regionPage }) => {
          regionPage.regionResources.defer(() => {});
          return 'broken region';
        }, head: {
          css: '/style/region-broken.css',
          elements: [new DOM('meta', { name: 'region-bind-gate', on: { async ready() {
            await fetch('/region-bind-gate');
            throw new Error('region head binding failed');
          } } }, [])],
        } }),
      };
      page.body = () => <main>{page.regionContent}</main>;
    });
  },
  async mountSameIdAnalyticsApps() {
    const firstRoot = document.createElement('div');
    firstRoot.id = 'analytics-instance-one';
    const secondRoot = document.createElement('div');
    secondRoot.id = 'analytics-instance-two';
    document.body.append(firstRoot, secondRoot);
    const first = createApp('same-analytics-id', false);
    const second = createApp('same-analytics-id', false);
    const firstEvents: unknown[] = [];
    const secondEvents: unknown[] = [];
    first.analytics(event => { firstEvents.push(event); });
    second.analytics(event => { secondEvents.push(event); });
    const stopFirst = await first.render({ id: firstRoot.id, hydrate: false });
    const stopSecond = await second.render({ id: secondRoot.id, hydrate: false });
    analyticsPair = { first, second, firstEvents, secondEvents, stopFirst, stopSecond, firstRoot, secondRoot };
    return true;
  },
  navigateAnalyticsPair(which: 'first' | 'second', path: string) {
    (which === 'first' ? analyticsPair?.first : analyticsPair?.second)?.history.navigate(path);
  },
  getAnalyticsPairEvents() {
    return { first: analyticsPair?.firstEvents ?? [], second: analyticsPair?.secondEvents ?? [] };
  },
  disposeAnalyticsPair() {
    if (!analyticsPair) return;
    analyticsPair.stopFirst(); analyticsPair.stopSecond();
    analyticsPair.first.dispose(); analyticsPair.second.dispose();
    analyticsPair.firstRoot.remove(); analyticsPair.secondRoot.remove();
    analyticsPair = undefined;
  },
  async testUnconfiguredLanguage(initial: string | null, external?: string | null) {
    const documentElement = document.documentElement;
    const initialPath = location.pathname;
    if (initial === null) documentElement.removeAttribute('lang');
    else documentElement.setAttribute('lang', initial);
    const root = document.createElement('div');
    root.id = `host-language-${Math.random().toString(36).slice(2)}`;
    document.body.append(root);
    const hostApp = new Yvee({ history: false, client: '/client.js' });
    class HostLanguagePage extends Page {
      override body() { return <p>Host language</p>; }
    }
    class HostOverrideLanguagePage extends Page {
      override lang = 'es';
      override body() { return <p>Spanish host language</p>; }
    }
    hostApp.route(location.pathname)(HostLanguagePage);
    hostApp.route('/lang-es')(HostOverrideLanguagePage);
    const stop = await hostApp.render({ id: root.id, hydrate: false });
    const mounted = documentElement.getAttribute('lang');
    hostApp.history.navigate('/lang-es');
    await waitForDocumentLanguage('es');
    const afterOverride = documentElement.getAttribute('lang');
    hostApp.history.navigate(initialPath);
    await waitForDocumentLanguage(initial);
    const afterInherit = documentElement.getAttribute('lang');
    if (external !== undefined) {
      if (external === null) documentElement.removeAttribute('lang');
      else documentElement.setAttribute('lang', external);
    }
    stop();
    hostApp.dispose();
    const afterDispose = documentElement.getAttribute('lang');
    root.remove();
    return { mounted, afterOverride, afterInherit, afterDispose };
  },
  async testLanguageOwnerSplice() {
    const documentElement = document.documentElement;
    const previousLanguage = documentElement.getAttribute('lang');
    const id = Math.random().toString(36).slice(2);
    let older: StagedHeadCleanup | undefined;
    let newer: StagedHeadCleanup | undefined;
    documentElement.setAttribute('lang', 'de');
    try {
      older = applyHead({}, `language-older-${id}`, { deferTitle: true, documentLanguage: 'es' }) as StagedHeadCleanup;
      await older.ready;
      older.install();
      newer = applyHead({}, `language-newer-${id}`, { deferTitle: true, documentLanguage: 'fr' }) as StagedHeadCleanup;
      await newer.ready;
      newer.install();
      documentElement.setAttribute('lang', 'it');
      older();
      const externalLanguage = documentElement.getAttribute('lang');
      documentElement.setAttribute('lang', 'fr');
      newer();
      return { externalLanguage, restoredLanguage: documentElement.getAttribute('lang') };
    } finally {
      newer?.();
      older?.();
      if (previousLanguage === null) documentElement.removeAttribute('lang');
      else documentElement.setAttribute('lang', previousLanguage);
    }
  },
  attributeEditable, attributeValue, attributeChecked,
  styleBackground, styleAccent, refTarget,
  replaceRefTarget: async () => {
    refBranch.value = <button id="ref-target" ref={refTarget}>Replacement target</button>;
    await refBranch.flush();
  },
  setAttributeValueProperty(value: string) {
    document.querySelector<HTMLInputElement>('#attribute-value')!.value = value;
  },
  get reused() { return original === document.querySelector('button'); },
  dispose: () => dispose(),
  remount: async () => { dispose = await app.render(nonce ? { nonce } : {}); },
  secondary: async () => {
    const element = document.createElement('div');
    element.id = 'secondary'; document.body.append(element);
    const other = createApp('secondary', false);
    const stop = await other.render({ id: 'secondary' });
    return { other, stop };
  },
};
Object.assign(window, { fixture });
app.onError = error => { fixture.routeErrors.push(error instanceof Error ? error.message : String(error)); };
dispose = await app.render(nonce ? { nonce } : {});
if (location.pathname === '/preferences') {
  interface Preferences { theme: 'light' | 'dark' }
  const isPreferences = (value: unknown): value is Preferences =>
    typeof value === 'object' && value !== null && 'theme' in value
    && (value.theme === 'light' || value.theme === 'dark');
  const saved = local.get('preferences', isPreferences).value;
  if (saved !== undefined) preferenceTheme.value = saved.theme;
}
Object.assign(window, { runReactiveBenchmark });
document.documentElement.dataset.ready = 'yes';

// Isolated layout ownership probe; the fixture's main app stays mounted.
(window as unknown as { layoutOwnershipProbe: () => Promise<unknown> }).layoutOwnershipProbe = async () => {
  const host = document.createElement('div');
  host.id = `layout-probe-${Math.random().toString(36).slice(2)}`;
  document.body.append(host);
  const probe = new Yvee({ history: false });
  const observed = State('before');
  const seen: string[] = [];
  let cleanups = 0;
  class First extends Page { override body() { return <p>first</p>; } }
  class Second extends Page { override body() { return <p>second</p>; } }
  probe.route(location.pathname)(First);
  probe.route('/layout-probe-second')(Second);
  probe.Main(async (content, { resources }) => {
    const { StateHook } = await import('../../src');
    const stop = await StateHook<[string]>(value => { seen.push(value); }, [observed]);
    resources.defer(() => { cleanups++; stop(); });
    return <section><span id="layout-probe-value">{observed}</span>{content}</section>;
  });
  const stop = await probe.render({ id: host.id, hydrate: false });
  observed.value = 'mounted'; await observed.flush();
  const before = host.querySelector('#layout-probe-value')?.textContent;
  probe.history.navigate('/layout-probe-second');
  for (let n = 0; n < 300 && host.querySelector('p')?.textContent !== 'second'; n++) await new Promise(resolve => setTimeout(resolve, 10));
  const afterNavigation = cleanups;
  observed.value = 'navigated'; await observed.flush();
  const after = host.querySelector('#layout-probe-value')?.textContent;
  stop();
  observed.value = 'disposed'; await observed.flush();
  host.remove();
  return { before, after, afterNavigation, cleanups, seen };
};

(window as unknown as { layoutPendingProbe: () => Promise<unknown> }).layoutPendingProbe = async () => {
  const host = document.createElement('div');
  host.id = `layout-pending-${Math.random().toString(36).slice(2)}`;
  document.body.append(host);
  const probe = new Yvee({ history: false });
  class First extends Page { override body() { return <p>page</p>; } }
  probe.route(location.pathname)(First);
  let release!: () => void, started!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const entered = new Promise<void>(resolve => { started = resolve; });
  const cleaned: number[] = [];
  let count = 0;
  probe.Main(async (content, { resources }) => {
    const attempt = count++;
    resources.defer(() => cleaned.push(attempt));
    if (attempt === 0) { started(); await gate; resources.defer(() => cleaned.push(10)); }
    return <section data-attempt={String(attempt)}>{content}</section>;
  });
  const first = probe.render({ id: host.id, hydrate: false });
  await entered;
  const stop = await probe.render({ id: host.id, hydrate: false });
  const afterRemount = [...cleaned];
  release(); await first;
  const afterStale = [...cleaned];
  const displayed = host.querySelector('section')?.getAttribute('data-attempt');
  stop(); host.remove();
  return { afterRemount, afterStale, displayed, final: cleaned };
};

(window as unknown as { layoutFailureProbe: () => Promise<unknown> }).layoutFailureProbe = async () => {
  const makeHost = () => {
    const host = document.createElement('div');
    host.id = `layout-failure-${Math.random().toString(36).slice(2)}`;
    document.body.append(host); return host;
  };
  const create = () => {
    const probe = new Yvee({ history: false });
    class Current extends Page { override body() { return <p>page</p>; } }
    probe.route(location.pathname)(Current);
    probe.onError = () => {};
    return probe;
  };
  const hydrationHost = makeHost(), hydrationApp = create();
  let hydrationCleanups = 0;
  hydrationApp.Main((content, { resources }) => {
    resources.defer(() => hydrationCleanups++);
    return <section>{content}</section>;
  });
  const stopFirst = await hydrationApp.render({ id: hydrationHost.id, hydrate: false });
  const firstNode = hydrationHost.firstElementChild;
  stopFirst();
  const stopSecond = await hydrationApp.render({ id: hydrationHost.id, hydrate: true });
  const adopted = hydrationHost.firstElementChild === firstNode;
  const beforeHydrationStop = hydrationCleanups;
  stopSecond(); hydrationHost.remove();

  const missingApp = create();
  let missingLayoutCalls = 0;
  missingApp.Main(content => { missingLayoutCalls++; return content; });
  let missingError = '';
  try { await missingApp.render({ id: 'missing-layout-resource-host' }); }
  catch (error) { missingError = (error as Error).message; }
  const missingDisposed = missingApp.resources.disposed;

  const failedHost = makeHost(), failedApp = create();
  const cleanupOrder: string[] = [];
  failedApp.Main((_content, { resources }) => {
    failedApp.resources.defer(() => { cleanupOrder.push('app'); throw new Error('app cleanup'); });
    resources.defer(() => { cleanupOrder.push('layout'); throw new Error('layout cleanup'); });
    throw new Error('layout failure');
  });
  let failure: unknown;
  try { await failedApp.render({ id: failedHost.id, hydrate: false }); }
  catch (error) { failure = error; }
  const failureErrors = (failure as AggregateError)?.errors;
  const primary = failureErrors?.[0]?.message;
  const cleanup = failureErrors?.[1] as AggregateError | undefined;
  const cleanupCount = cleanup?.errors.length;
  failedHost.remove();

  const bindingHost = makeHost(), bindingApp = create();
  bindingHost.innerHTML = '<i>previous</i>';
  let bindingCleanups = 0;
  bindingApp.Main((content, { resources }) => {
    resources.defer(() => bindingCleanups++);
    return <section on={{ ready() { throw new Error('binding failed'); } }}>{content}</section>;
  });
  let bindingFailure = '';
  try { await bindingApp.render({ id: bindingHost.id, hydrate: true }); }
  catch (error) { bindingFailure = (error as Error).message; }
  const rollback = bindingHost.innerHTML;
  bindingHost.remove();
  return { adopted, beforeHydrationStop, hydrationCleanups, missingLayoutCalls, missingError, missingDisposed, cleanupOrder, primary, cleanupCount, bindingCleanups, bindingFailure, rollback };
};

(window as unknown as { mountRollbackErrorProbe: () => Promise<unknown> }).mountRollbackErrorProbe = async () => {
  const { mountRoot } = await import('../../src/yvee/client/mount');
  const host = document.createElement('div');
  host.id = `mount-rollback-${Math.random().toString(36).slice(2)}`;
  host.innerHTML = '<i>original</i>';
  const original = host.firstChild;
  document.body.append(host);
  const called: string[] = [];
  const primary = new Error('binding primary');
  const owner = { bindInitial() { return {
    ready: Promise.reject(primary),
    retire() { called.push('retire'); throw new Error('retire failure'); },
  }; } };
  const stagedHead = Object.assign(() => { called.push('head'); throw new Error('head failure'); }, {
    capturePrevious() {}, install() {},
  });
  let failure: unknown;
  try {
    await mountRoot({ element: host, id: host.id, root: State<unknown[]>(['replacement']), hydrate: false,
      owner: owner as never, stagedHead: stagedHead as never, layoutContext: { resources: new (await import('../../src')).DisposalScope() } });
  } catch (error) { failure = error; }
  const errors = (failure as AggregateError).errors;
  const result = { called, errors: errors.map((error: Error) => error.message), primaryPreserved: errors[0] === primary,
    markup: host.innerHTML, originalRestored: host.firstChild === original };
  host.remove();
  return result;
};
