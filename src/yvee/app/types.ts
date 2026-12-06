import type { IStateful } from "@/core/core.core";
import type { maybePromise } from "@/utils";
import type { DOMContext } from "@/dom/render/contracts.dom";
import type { DisposalScope } from "@/core/disposal.core";

export interface LayoutContext { readonly resources: DisposalScope }
export type Layout = (content: IStateful<unknown[]>, context: LayoutContext) => maybePromise<DOMContext>;

export interface YveeOptions {
  base?: string;
  history?: boolean;
  id?: string;
  /** Browser entry directory or JavaScript file URL. Defaults to `.`, which resolves to `./index.js` relative to the app's base URL. */
  client?: string;
  index?: string;
}

export interface MountOptions<T> {
  id?: string;
  data?: T;
  class?: string | string[];
  hydrate?: boolean;
  nonce?: string;
}

export interface BrowserYveeOptions {
  base?: string;
  id?: string;
  history?: boolean;
}

export interface ServerYveeOptions {
  base?: string;
  id?: string;
  client?: string;
  index?: string;
}
