import type { Ref } from "@/core/ref.core";
import type { CSSStyle } from "./style.dom";
import type { DVal } from "./value-types.attr.dom";
import type { DOMEvents } from "./events.dom";

/**
 * Shared attributes accepted by Yvee function components. Unlike intrinsic
 * element attributes, this shape has no open string index signature, so a
 * component's declared props remain typo-checked.
 */
export interface DOMComponentAttr<T = DVal> {
  [key: `data-${string}`]: T;
  [key: `aria-${string}`]: T;
  anchor?: T | undefined;
  autocorrect?: T | undefined;
  autofocus?: T | undefined;
  enterkeyhint?: T | undefined;
  exportparts?: T | undefined;
  inert?: T | undefined;
  inputmode?: T | undefined;
  is?: T | undefined;
  itemid?: T | undefined;
  itemref?: T | undefined;
  itemscope?: T | undefined;
  itemtype?: T | undefined;
  nonce?: T | undefined;
  part?: T | undefined;
  popover?: T | undefined;
  virtualkeyboardpolicy?: T | undefined;
  writingsuggestions?: T | undefined;
  accesskey?: T | undefined;
  autocapitalize?: T | undefined;
  class?: T | T[] | undefined;
  key?: unknown;
  on?: DOMEvents<any> | undefined;
  ref?: Ref<any> | undefined;
  contenteditable?: T | undefined;
  dir?: T | undefined;
  disabled?: T | undefined;
  draggable?: T | undefined;
  hidden?: T | undefined;
  id?: T | undefined;
  itemprop?: T | undefined;
  lang?: T | undefined;
  role?: T | undefined;
  slot?: T | undefined;
  spellcheck?: T | undefined;
  style?: CSSStyle | string | undefined;
  tabindex?: T | undefined;
  title?: T | undefined;
  translate?: T | undefined;
}

/**
 * Attributes accepted by intrinsic Yvee elements. Optional attributes are
 * declared as `?: T | undefined` so conditionally-present values type-check
 * under `exactOptionalPropertyTypes`; an explicitly undefined attribute is
 * dropped during render. Data and ARIA attributes stay open by name through
 * the corresponding template-literal properties on `DOMComponentAttr`.
 */
export interface IntrinsicAttr<T = DVal> extends DOMComponentAttr<T> {}

/** Open attributes for generic renderer APIs and custom elements. */
export interface EAttr<T = DVal> extends DOMComponentAttr<T> {
  [key: `data-${string}`]: any;
  [key: `aria-${string}`]: any;
  [key: string]: any;
}
