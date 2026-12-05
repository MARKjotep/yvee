import { createApp, metrics, counter, reactiveText, reactiveURL, stateErrors, largeItems, replaceLargeItems, largeFineRows, replaceFineItem, attributeEditable, attributeValue, attributeChecked, styleBackground, styleAccent, refTarget, refBranch, preferenceTheme } from './app';
import { IndexedDatabase, Schema, t, local, session } from '../../src';
import { runReactiveBenchmark } from './reactive-benchmark';
import { DOM } from '../../src/dom/render/node.dom';
import { Page, Yvee } from '../../src';
import { applyHead, type StagedHeadCleanup } from '../../src/yvee/rendering/head/browser';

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
