import { DisposalScope } from "@/core/disposal.core";
import { State, type IStateful } from "@/core/state/stateful.core";
import type { Guard } from "../guards";
import type { Page } from "../pages/page";
import { normalizePath, toURL, type YveeURL } from "../routing/path";
import type { BrowserYveeOptions, MountOptions } from "./types";
import { BrowserAppSupport } from "./browser";
import { YveeAppCore } from "./core";

/** Browser-focused app facade. The consuming application loads its own entry script. */
export class BrowserYvee<
  TData extends Record<string, unknown> = Record<string, unknown>,
> extends YveeAppCore<TData, BrowserYvee<TData>> {
  readonly url: IStateful<YveeURL>;
  readonly loading: IStateful<boolean>;
  readonly history: {
    navigate: (path: string | YveeURL, state?: Record<string, unknown>) => void;
    replace: (path: string | YveeURL, state?: Record<string, unknown>) => void;
    back: () => void;
    forward: () => void;
  };
  resources = new DisposalScope();
  onError?: (error: unknown, url: YveeURL) => void;

  private readonly root: IStateful<unknown[]>;
  private readonly browser: BrowserAppSupport<TData, BrowserYvee<TData>>;

  constructor(options: BrowserYveeOptions = {}) {
    const generatedId = options.id === undefined;
    const id = options.id ?? Math.random().toString(36).slice(2, 9);
    const base = normalizePath(options.base ?? "/");
    super(id, base);
    this.bindApp(this);
    this.url = State(toURL("/"));
    this.loading = State(false);
    this.root = State<unknown[]>([], { onError() {} });
    this.head({
      base: [{ href: base === "/" ? "/" : `${base}/` }],
      meta: [
        { charset: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1.0" },
      ],
    });
    this.browser = new BrowserAppSupport(
      this,
      this,
      this.root,
      (url, signal, error) => this.load(url, signal, error),
      { base, history: options.history ?? true, hasGeneratedId: generatedId },
      {
        onLoading: loading => { this.loading.value = loading; },
        onError: (error, url) => {
          if (this.onError) this.onError(error, url);
          else console.error("Yvee page transition failed");
        },
        onMount: () => {
          if (this.resources.disposed) this.resources = new DisposalScope();
        },
        onUnmount: () => this.resources.dispose(),
      },
      () => this.getAnalyticsCallback(),
    );
    this.history = {
      navigate: (path, state) => this.browser.client.navigate(path, state),
      replace: (path, state) => this.browser.client.navigate(path, state, true),
      back: () => this.browser.client.back(),
      forward: () => this.browser.client.forward(),
    };
  }

  use(...guards: Guard<BrowserYvee<TData>, Page<TData>, TData>[]) {
    return super.use(...guards);
  }

  mount(options: MountOptions<TData> = {}): Promise<() => void> {
    return this.browser.mount(options);
  }

  dispose() {
    this.browser.dispose();
  }
}
