import { Yvee, Page, State, Ref, regionTree, regionLevel } from '../../src';
import { DOM, dom, frag } from '../../src/dom/render/node.dom';
import { JsxProbe, KeyedList } from './jsx-runtime';

export const metrics = { clicks: 0, live: 0, readyCommits: 0, globalEvents: 0, pages: 0, pageEvents: 0, lateReadyReturned: 0, delayedLoaderDisposed: 0, delayedLoaderReturned: 0, hydrationReady: 0, appDeadlineExpired: 0, appDeadlineAborted: false };
export const counter = State(0);
export const preferenceTheme = State<'light' | 'dark'>('light');
export const refTarget = new Ref<HTMLButtonElement>();
export const refBranch = State<unknown>(<button id="ref-target" ref={refTarget}>Ref target</button>);
export const hostile = '<img src=x onerror="globalThis.injected=true"></script>';
export const reactiveText = State('initial');
export const stateErrors: string[] = [];
export const leaveControl: { decision: 'allow' | 'stop' | 'throw' | 'redirect' | 'loop' | 'reentrant' | 'pending'; calls: string[]; release?: (value: 'allow' | 'stop') => void; signals: AbortSignal[]; onAbortNavigate?: string } = { decision: 'allow', calls: [], signals: [] };
export { keyedControl, keyedItems, keyedMetrics, keyedView, keyedSweep, tableItems, repairItems, leftItems, rightItems, leftNestedItems, rightNestedItems, setKeyedItems, setKeyedMode } from './keyed';
import { keyedView, keyedSweep, keyedTableTree, keyedParserRepairTree, keyedNestedAndSiblingsTree, setKeyedMode } from './keyed';
declare global {
  interface GlobalEventHandlersEventMap {
    'yvee-ping': CustomEvent<string>;
  }
}
export const reactiveURL = State('/safe', { onError: error => stateErrors.push(String(error)) });
export const attributeEditable = State(true);
export const attributeValue = State('attribute value');
export const attributeChecked = State(true);
export const styleBackground = State('rgb(255, 0, 0)');
export const styleAccent = State('red');
const semanticSubmitLabel = State('Save draft');
const semanticStatus = State('Profile not saved');
const semanticLinkLabel = State('Continue to edit');
const semanticAlerts = State(false);
const semanticAlertsLabel = State('Alerts off');
const identityText = State('<img src=x onerror="globalThis.injected=true">');
const identityBranch = State<unknown>(<span data-branch="first">first branch</span>);
export const largeItems = State(makeLargeItems(500));
export function replaceLargeItems(count: number, changedIndex = -1) {
  largeItems.value = makeLargeItems(count, changedIndex);
}
export const largeFineRows = Array.from({ length: 500 }, (_, index) => State(`Item ${index}`));
export function replaceFineItem(index: number) {
  const row = largeFineRows[index];
  if (row) row.value = `Updated item ${index}`;
}

function makeLargeItems(count: number, changedIndex = -1) {
  return Array.from({ length: count }, (_, index) =>
    new DOM('li', {}, [index === changedIndex ? `Updated item ${index}` : `Item ${index}`]),
  );
}

export function createApp(id: string | undefined = undefined, history = true, client = '/client.js', base = '/') {
  const inBase = (path: string) => base === '/' ? path : `${base}${path}`;
  class FixturePage extends Page {
    override async pageWillLeave(context: import('../../src').PageLeaveContext) {
      if (this.params.name !== 'leave-a') return;
      leaveControl.calls.push(context.to.path);
      leaveControl.signals.push(context.signal);
      context.signal.addEventListener('abort', () => { if (leaveControl.onAbortNavigate) { const path = leaveControl.onAbortNavigate; delete leaveControl.onAbortNavigate; leaveControl.decision = 'allow'; app.history.navigate(path); } }, { once: true });
      if (leaveControl.decision === 'throw') throw new Error('leave rejected');
      if (leaveControl.decision === 'loop') return { kind: 'redirect' as const, to: '/leave-b' };
      if (leaveControl.decision === 'reentrant') { leaveControl.decision = 'allow'; app.history.navigate('/leave-c'); return { kind: 'stop' as const }; }
      if (leaveControl.decision === 'redirect' && context.to.path !== '/leave-c') return { kind: 'redirect' as const, to: '/leave-c' };
      if (leaveControl.decision === 'redirect') return;
      if (leaveControl.decision === 'pending') {
        const decision = await new Promise<'allow' | 'stop'>(resolve => { leaveControl.release = resolve; });
        return { kind: decision };
      }
      return { kind: leaveControl.decision };
    }
    override async fetch() {
      if (typeof window !== 'undefined') {
        metrics.pages++;
        this.resources.defer(() => { metrics.pages--; });
        this.resources.listen(window, 'page-resource', () => { metrics.pageEvents++; });
      }
      if (typeof window !== 'undefined' && this.params.name === 'hydration-effects') {
        const key = new URL(location.href).searchParams.get('case') ?? 'default';
        await fetch(`/hydration-effects-hit?case=${encodeURIComponent(key)}`);
      }
      if (typeof window !== 'undefined' && this.params.name === 't926-stalled') {
        await fetch('/t926-navigation-gate', { signal: this.resources.signal });
      }
      if (typeof window !== 'undefined' && this.params.name === 'slow') {
        this.resources.defer(() => { metrics.delayedLoaderDisposed++; });
        await fetch('/gate');
        metrics.delayedLoaderReturned++;
      }
      if (typeof window !== 'undefined' && this.params.name === 'app-deadline') {
        const requestedDeadline = Number(new URL(location.href).searchParams.get('deadline') ?? 1_500);
        const deadline = AbortSignal.timeout(Number.isSafeInteger(requestedDeadline) && requestedDeadline > 0 ? requestedDeadline : 1_500);
        const signal = AbortSignal.any([this.resources.signal, deadline]);
        signal.addEventListener('abort', () => {
          metrics.appDeadlineAborted = true;
          if (deadline.aborted) metrics.appDeadlineExpired++;
        }, { once: true });
        await fetch('/deadline-gate', { signal });
      }
      return {};
    }
    override head() {
      const name = this.params.name ?? this.params.slug ?? 'a';
      if (name === 'badheadready') return { title: 'Broken head', elements: [new DOM('meta', { name: 'broken', content: 'x', on: { ready() { throw new Error('head ready failed'); } } }, [])] };
      if (name === 'badhead') return { meta: [{ name: 'temporary', content: 'remove-me' }, { onload: 'bad' }] };
      if (name === 'matrix-opaque') return {
        title: `Route ${name}`, description: name,
        link: [{ rel: 'stylesheet', href: 'https://opaque.example.test/route.css' }],
      };
      return {
        title: `Route ${name}`, description: name,
        css: inBase(`/style/${name}.css`),
        ...(name === 'matrix-conditional' ? {
          link: [{ rel: 'stylesheet', href: inBase('/style/matrix-conditional.css'), media: '(min-width: 0px)' }],
        } : {}),
        style: '.spacer { height: 2000px }',
        ...(name === 'base' ? { base: [{ href: id === 'secondary' ? '/secondary-base/' : '/primary-base/' }] } : {}),
        ...(name === 'security' ? {
          script: [{ body: 'globalThis.trustedRuns = (globalThis.trustedRuns || 0) + 1;' }],
          elements: [new DOM('meta', { name: 'reactive', content: reactiveText }, []), new DOM('style', {}, [':root { --fixture-trusted: yes; }'])],
        } : {}),
      };
    }
    override body(): unknown {
      const name = this.params.name ?? this.params.slug ?? 'a';
      if (name === 'leave-a') return <section><h1>leave-a</h1><input id="draft" value="" /><a href="/leave-b">Leave</a></section>;
      if (name.startsWith('t926-')) {
        const rejected = name === 't926-bind-failure';
        const short = name === 't926-short' || rejected
          || (name === 't926-variable' && typeof document !== 'undefined' && document.documentElement.dataset.t926Short === 'yes');
        const late = name === 't926-late';
        return <section data-scroll-fixture={name}>
          <h1>{name}</h1>
          <nav aria-label="Scroll fixture links" style={{ position: 'fixed', insetInlineEnd: '12px', insetBlockStart: '0', display: 'flex', gap: '8px', zIndex: 1 }}>
            <a href={inBase('/t926-b')}>B</a>
            <a href={inBase('/t926-b#t926-anchor')}>Hash</a>
            <a href={inBase('/t926-short')}>Short</a>
            <a href={inBase('/t926-stalled')}>Stalled</a>
            <a href={inBase('/t926-bind-failure')}>Failed</a>
            <a href={inBase('/t926-late#t926-late-anchor')}>Late hash</a>
          </nav>
          {rejected && <button hidden type="button" on={{ async ready() {
            await fetch('/t926-binding-gate');
            throw new Error('Controlled scroll fixture bind failure');
          } }}>Fail binding</button>}
          {!short && <>
            <div style={{ height: '1190px' }} aria-hidden="true" />
            {!late && <p id="t926-anchor" style={{ scrollMarginTop: '24px' }}>Existing section</p>}
            <div data-scroll-tail="" style={{ height: '1700px' }} aria-hidden="true" />
          </>}
        </section>;
      }
      if (name === 'chunk-recovery' && typeof window !== 'undefined') {
        const routeEntryURL = new URL('/generated/route-a.js', window.location.href).href;
        return import(routeEntryURL).then(async routeModule => {
          await (routeModule as { load(): Promise<unknown> }).load();
          return <section><h1>{name}</h1></section>;
        });
      }
      if (name === 'ssr-parser-parity') return <section id="ssr-parser-fixture">
        <p id="invalid-paragraph">
          paragraph start
          <div id="invalid-block">block content</div>
          <span id="invalid-inline">inline content</span>
        </p>
        <div id="svg-owner">
          {new DOM('svg', { id: 'parity-svg', xmlns: 'http://www.w3.org/2000/svg', 'xmlns:xlink': 'http://www.w3.org/1999/xlink', viewBox: '0 0 10 10' }, [
            new DOM('defs', {}, [new DOM('path', { id: 'parity-shape', d: 'M0 0h10v10z' }, [])]),
            new DOM('use', { id: 'parity-use', 'xlink:href': '#parity-shape' }, []),
          ])}
        </div>
      </section>;
      if (name === 'text-identity') return <section id="text-identity">
        <h1>Text identity</h1>
        <div id="text-static">
          <p id="escaped">&lt;script&gt;literal &amp; safe&lt;/script&gt;</p>
          <p id="adjacent">{'left'}{42}{' right'}</p>
          <p id="unicode">{'こんにちは'}{' — '}🧪</p>
          <p id="empty">{null}{undefined}{''}</p>
          <p id="boolean">{false}</p>
          <p id="nested-fragments"><>outer <>inner <em>nested</em></> end</></p>
        </div>
        <div id="text-owner"><span id="text-before">before</span><p id="reactive-owner">{identityText}</p><span id="text-after">after</span></div>
        <div id="branch-owner">{identityBranch}</div>
        <button id="update-text" on={{ click() { identityText.value = '<svg onload="globalThis.injected=true">updated & safe</svg>'; } }}>Update text</button>
        <button id="update-branch" on={{ click() { identityBranch.value = <span data-branch="second">second branch</span>; } }}>Update branch</button>
      </section>;
      if (name === 'attributes') return <section id="attribute-fixture">
        <input id="attribute-value" value={attributeValue} />
        <input id="attribute-checked" type="checkbox" checked={attributeChecked} />
        <div id="attribute-editable" contenteditable={attributeEditable} data-enabled={true} aria-hidden={false} />
      </section>;
      if (name === 'styles') return <section id="style-fixture">
        <div id="style-target" class={['style-card', 'active']} style={{ backgroundColor: styleBackground, '--accent': styleAccent }} />
      </section>;
      if (name === 'preferences') return <main id="preferences"><h1>Preferences</h1><p data-theme>{preferenceTheme}</p></main>;
      if (name === 'accessible' || name === 'accessible-next') return <section>
        <h1>{name}</h1>
        <nav aria-label='Pages'><a href='/accessible-next'>Next page</a></nav>
        <button>Save draft</button>
        <a href='/accessible-next'>Continue</a>
      </section>;
      if (name === 'semantic-interaction') return <section id="semantic-interaction">
        <h1>Semantic interaction</h1>
        <form aria-label="Profile" on={{ submit(event) {
          event.preventDefault();
          semanticSubmitLabel.value = 'Saved';
          semanticStatus.value = 'Profile saved';
          semanticLinkLabel.value = 'Continue to review';
        } }}>
          <label for="semantic-name">Display name</label>
          <input id="semantic-name" name="name" required />
          <button>{semanticSubmitLabel}</button>
        </form>
        <p role="status" aria-live="polite">{semanticStatus}</p>
        <button type="button" aria-pressed={semanticAlerts} on={{ click() {
          semanticAlerts.value = !semanticAlerts.value;
          semanticAlertsLabel.value = semanticAlerts.value ? 'Alerts on' : 'Alerts off';
        } }}>{semanticAlertsLabel}</button>
        <a href="/accessible-next">{semanticLinkLabel}</a>
      </section>;
      if (name === 'skip-link') return <section id="skip-link-fixture">
        <a href="/skip-link#main-content">Skip to main content</a>
        <nav aria-label="Pages"><a href="/accessible-next">Next page</a></nav>
        <main id="main-content" tabindex="-1">
          <h1>Main content</h1>
          <p>Meaningful page content begins here.</p>
        </main>
      </section>;
      if (name === 'large') return <section><h1>large</h1><ul>{largeItems}</ul></section>;
      if (name === 'large-fine') return <section><h1>large-fine</h1><ul>{largeFineRows.map(row => <li>{row}</li>)}</ul></section>;
      if (name === 'keyed-table') return <section id="keyed-table-page"><span id="keyed-sweep">{keyedSweep}</span>{keyedTableTree()}</section>;
      if (name === 'keyed-repair') return <section id="keyed-repair-page"><span id="keyed-sweep">{keyedSweep}</span>{keyedParserRepairTree()}</section>;
      if (name === 'keyed-nested') return <section id="keyed-nested-page"><span id="keyed-sweep">{keyedSweep}</span>{keyedNestedAndSiblingsTree()}</section>;
      if (name === 'keyed') {
        setKeyedMode('keyed');
        return <section id="keyed-page"><h1>keyed</h1><span id="keyed-sweep">{keyedSweep}</span><div id="keyed-owner">{keyedView}</div></section>;
      }
      if (name === 'refs') return <section id="ref-fixture"><h1>refs</h1><div id="ref-owner">{refBranch}</div></section>;
      if (name === 'custom-elements') return <section id="custom-elements-fixture">
        <h1>custom elements</h1>
        {new DOM('yvee-probe', {
          id: 'yvee-probe',
          'data-contract': 'preserved',
          'aria-label': 'Yvee custom element',
          on: {
            'yvee-ping': function (event) {
              const detail: string = event.detail;
              this.setAttribute('data-event-detail', detail);
            },
          },
        }, [
          new DOM('span', { slot: 'label', id: 'custom-label' }, ['Named slot child']),
          new DOM('p', { id: 'custom-default' }, ['Default slot child']),
        ])}
      </section>;
      if (name === 'jsx-runtime') return <section>
        <h1>jsx runtime</h1>
        <JsxProbe label='automatic'>
          <p>child</p>
        </JsxProbe>
        <KeyedList items={['one', 'two']} />
      </section>;
      return <section>
        <h1>{name === 'slowcommit' ? async () => { await fetch('/commit-gate'); return name; } : name}</h1>
        <button on={{ click() { metrics.clicks++; counter.value++; },
          async ready() {
            if (name === 'badready') { await fetch('/ready-gate'); throw new Error('ready failed'); }
            if (name === 'nested-badready') { await fetch('/nested-ready-gate'); throw new Error('nested ready failed'); }
            if (name === 'badcommit') throw new Error('commit failed');
            if (name === 'slowready') { await fetch('/ready-gate'); metrics.lateReadyReturned++; }
            if (name === 'slowreadybad') { await fetch('/ready-gate'); metrics.lateReadyReturned++; throw new Error('late ready failed'); }
            if (name === 'hydration-effects') metrics.hydrationReady++;
          metrics.live++; metrics.readyCommits++; return () => { metrics.live--; };
          },
          resize() { metrics.globalEvents++; },
        }}>{counter}</button>
        <a href={inBase('/b')}>Go B</a><a href={inBase('/c')}>Go C</a>
        <a href={inBase('/b')} target='_blank'>Target</a>
        <a href={inBase('/b')} download>Download</a>
        <a href='https://example.com/'>External</a>
        <p class='hostile' title={hostile}>{hostile}</p><p class='reactive'>{reactiveText}</p><a class='reactive-url' href={reactiveURL}>Reactive URL</a>
        <div class='spacer'>Spacer</div><p id={`${id ?? 'fixture'}-anchor`}>Anchor</p>
      </section>;
    }
  }
  class SpanishFixturePage extends FixturePage {
    override lang = "es";
    override regionParam = "tab";
    override defaultRegion = "overview";
    override regions = {
      overview: async () => ({
        default: () => <p>lang-region-overview</p>,
        head: { lang: "fr" },
      }),
      details: async () => ({
        default: () => <p>lang-region-details</p>,
        head: { lang: "de" },
      }),
    };
    override body() {
      return {
        default: () => <section><h1>lang-es</h1>{this.regionContent}</section>,
        head: { lang: "ja" },
      };
    }
  }
  class CanonicalFixturePage extends Page {
    override regionParam = 'tab';
    override regions = regionTree({
      analytics: regionLevel({
        chrome: async () => ({ default: ({ outlet }) => outlet, head: { link: [
          { rel: 'stylesheet', href: '/style/chrome.css' },
          { rel: 'canonical', href: '/chrome' },
          { rel: 'alternate', href: '/alternate' },
        ] } }),
        views: {
          overview: async () => ({ default: () => <p>canonical-overview</p>, head: { link: [{ rel: 'canonical', href: '/overview' }] } }),
          details: async () => ({ default: () => <p>canonical-details</p>, head: { link: [{ rel: 'canonical', href: '/details' }] } }),
          inherited: async () => ({ default: () => <p>canonical-inherited</p> }),
          broken: async () => ({ default: () => <p>canonical-broken</p>, head: { link: [{ rel: 'canonical', href: '/broken' }], meta: [{ onload: 'bad' }] } }),
        },
      }),
    });
    override body() { return <section><h1>canonical-region</h1>{this.regionContent}</section>; }
  }
  const app = new Yvee(id === undefined ? { history, client, base } : { id, history, client, base });
  app.use(({ url }) => {
    if (url.path === '/leave-stop') return { kind: 'stop' };
    if (url.path === '/leave-throw') throw new Error('destination guard failed');
  });
  app.head({ lang: "en" });
  app.route('/lang-es')(SpanishFixturePage);
  app.route('/canonical-region')(CanonicalFixturePage);
  app.route('/articles/:slug')(FixturePage);
  app.route('/:name')(FixturePage);
  app.route('/')(FixturePage);
  return app;
}
