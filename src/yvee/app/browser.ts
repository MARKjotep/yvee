import { YveeClient } from "../client/runtime";
import { finishHydrationPass, startHydrationPass } from "../pages/page";
import type { YveeURL } from "../routing/path";
import type { ServerOptions, ServerRenderer } from "../rendering/server";
import type { IStateful } from "@/core/state/stateful.core";
import type { Layout, MountOptions } from "./types";
import { createAnalyticsSink, type CommittedRouteReceipt, type SiteAnalyticsCallback } from "../analytics";

interface BrowserCore<TData extends Record<string, unknown>, TApp> {
  id: string;
  data: TData;
  url: IStateful<YveeURL>;
  values: import("../rendering/head/config").HeadConfig;
  layout: Layout | undefined;
}

interface BrowserHooks {
  onMount?(): void;
  onUnmount(): void;
  onLoading?(loading: boolean): void;
  onError?(error: unknown, url: YveeURL): void;
}

/** Owns browser startup, hydration selection and the existing YveeClient. */
export class BrowserAppSupport<TData extends Record<string, unknown>, TApp> {
  readonly client: YveeClient;

  constructor(
    private readonly core: BrowserCore<TData, TApp>,
    private readonly app: TApp,
    root: IStateful<unknown[]>,
    load: (url: YveeURL, signal: AbortSignal, error?: number) => Promise<import("../client/load-page").PageLoad>,
    private readonly options: { base: string; history: boolean; hasGeneratedId: boolean },
    hooks: BrowserHooks,
    private readonly getAnalyticsCallback: () => SiteAnalyticsCallback | undefined = () => undefined,
  ) {
    this.client = new YveeClient({
      id: core.id,
      base: options.base,
      useHistory: options.history,
      url: core.url,
      root,
      app: this.app,
      load,
      getHead: () => core.values,
      getLayout: () => core.layout,
      onLoading: (loading) => hooks.onLoading?.(loading),
      onError: (error, url) => hooks.onError?.(error, url),
      onMount: () => hooks.onMount?.(),
      onUnmount: () => hooks.onUnmount(),
      createAnalyticsSink: () => this.createAnalyticsSink(),
    });
  }

  /** @internal Create an independent analytics consumer for each mount. */
  createAnalyticsSink(): (receipt: CommittedRouteReceipt) => void {
    return createAnalyticsSink(this.getAnalyticsCallback);
  }

  render(
    options: MountOptions<TData>,
    server: (options?: ServerOptions<TData>) => ServerRenderer<TData>,
  ) {
    this.prepare(options);
    const renderer = server({
      ...(options.id ? { id: options.id } : {}),
      ...(options.class ? { class: options.class } : {}),
      data: this.core.data,
    });
    return { renderer, mount: this.startMount(options) };
  }

  mount(options: MountOptions<TData> = {}) {
    this.prepare(options);
    return this.startMount(options);
  }

  private prepare(options: MountOptions<TData>) {
    const inBrowser = typeof document !== "undefined";
    this.core.data = options.data ??
      (inBrowser
        ? readBootstrapData<TData>(
            options.id ?? this.core.id,
            options.id === undefined && this.options.hasGeneratedId,
          )
        : undefined) ??
      ({} as TData);
  }

  private startMount(options: MountOptions<TData>) {
    const inBrowser = typeof document !== "undefined";
    const hydration = inBrowser ? startHydrationPass(this.app as object) : undefined;
    const mount = inBrowser
      ? this.client.mount({
          ...(options.id ? { id: options.id } : {}),
          ...(options.class ? { className: options.class } : {}),
          ...(options.hydrate === undefined ? {} : { hydrate: options.hydrate }),
          ...(options.nonce === undefined ? {} : { nonce: options.nonce }),
        }).then((stop) => {
          document.body.dataset.yveeReady = "true";
          return stop;
        })
      : Promise.resolve(() => {});
    if (hydration) {
      void mount.then(
        () => finishHydrationPass(hydration),
        () => finishHydrationPass(hydration),
      );
    }
    void mount.catch(() => {});
    return mount;
  }

  dispose() {
    this.client.dispose();
  }
}

/** Adopt the matching SSR payload, including legacy generated body-root IDs. */
export function readBootstrapData<T extends Record<string, unknown>>(
  owner: string,
  allowDocumentRootAdoption = false,
): T | undefined {
  const script = document.getElementById("ssr");
  if (!script?.textContent) return undefined;
  const declaredOwner = script.getAttribute?.("data-yvee-owner") ?? null;
  const legacyBodyOwner = document.body?.id;
  const hasDocumentRootOwner = legacyBodyOwner !== undefined && legacyBodyOwner !== "";
  if (
    declaredOwner !== null
      ? declaredOwner !== owner &&
        !(allowDocumentRootAdoption && hasDocumentRootOwner && legacyBodyOwner === declaredOwner)
      : legacyBodyOwner !== owner
  ) return undefined;
  try {
    const value: unknown = JSON.parse(script.textContent);
    if (typeof value === "object" && value !== null && !Array.isArray(value)) {
      return value as T;
    }
    throw new TypeError("Yvee SSR payload must be a JSON object.");
  } catch {
    console.error("Could not read Yvee SSR payload.");
    return undefined;
  }
}
