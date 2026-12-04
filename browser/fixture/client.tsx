import { createApp, metrics, counter, reactiveText, reactiveURL, stateErrors, largeItems, replaceLargeItems, largeFineRows, replaceFineItem, attributeEditable, attributeValue, attributeChecked, styleBackground, styleAccent, refTarget, refBranch, preferenceTheme } from './app';
import { IndexedDatabase, Schema, t, local, session } from '../../src';
import { Elem } from '../../src/$/element/element.$';
import { runReactiveBenchmark } from './reactive-benchmark';

const historyDisabled = new URLSearchParams(location.search).has('history-disabled');
const deployedBase = location.pathname === '/portal' || location.pathname.startsWith('/portal/') ? '/portal' : '/';
const app = createApp(undefined, !historyDisabled, deployedBase === '/' ? '/client.js' : '/portal/client.js', deployedBase);
const original = document.querySelector('button');
if (location.search.includes('mismatch')) original?.setAttribute('data-mismatch', 'yes');
const nonce = document.querySelector<HTMLScriptElement>("script[src='/client.js']")?.nonce;
let dispose = await app.render(nonce ? { nonce } : {});
if (location.pathname === '/preferences') {
  interface Preferences { theme: 'light' | 'dark' }
  const isPreferences = (value: unknown): value is Preferences =>
    typeof value === 'object' && value !== null && 'theme' in value
    && (value.theme === 'light' || value.theme === 'dark');
  const saved = local.get('preferences', isPreferences).value;
  if (saved !== undefined) preferenceTheme.value = saved.theme;
}
const fixture = {
  storage: { IndexedDatabase, Schema, t, local, session },
  app, metrics, counter, reactiveText, reactiveURL, stateErrors, largeItems, replaceLargeItems, largeFineRows, replaceFineItem,
  attributeEditable, attributeValue, attributeChecked,
  styleBackground, styleAccent, refTarget,
  childPropsPrototypeRegression: () => {
    const host = document.createElement('div');
    document.body.append(host);
    const props = Object.defineProperty({ id: 'child-props', value: 'assigned value' }, '__proto__', {
      value: { polluted: true }, enumerable: true, writable: true, configurable: true,
    });
    const parent = new Elem(host);
    const html = parent.newChild('input', props);
    const svg = parent.newChildNS('svg', props);
    return { html: html.e, svg: svg.e };
  },
  replaceRefTarget: async () => {
    refBranch.value = <button id="ref-target" ref={refTarget}>Replacement target</button>;
    await refBranch.flush();
  },
  setAttributeValueProperty(value: string) { new Elem(document.querySelector<HTMLInputElement>('#attribute-value')!).value = value; },
  setAttribute(element: Element, name: string, value: unknown) {
    new Elem(element).attr.set({ [name]: value });
  },
  reused: original === document.querySelector('button'),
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
Object.assign(window, { runReactiveBenchmark });
document.documentElement.dataset.ready = 'yes';
