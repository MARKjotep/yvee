import { isFunction } from "@/utils";
import type { DOMAttr, DOMContext, DOMComponent } from "./contracts.dom";
import type { maybePromise } from "@/utils";
import type { ElementAttributes, SVGAttributes } from "../attr/types.dom";
import type { IntrinsicRefAttributes } from "../attr/intrinsic-ref.attr.dom";

export class DOM {
  constructor(
    public tag: string,
    public attr: DOMAttr,
    public ctx: DOMContext[],
  ) {
    if (tag && !/^[A-Za-z][A-Za-z0-9._:-]*$/.test(tag)) {
      throw new TypeError(`Invalid DOM tag name: ${tag}`);
    }
  }
}

export async function dom(
  tag: string | DOMComponent,
  attr: DOMAttr | null = {},
  ...ctx: DOMContext[]
): Promise<DOM> {
  if (isFunction(tag)) {
    return await tag(attr ?? {}, ...ctx);
  }
  return new DOM(tag, attr ?? {}, ctx);
}

/**
 * JSX typing scoped to the classic `dom` factory. Keeping this namespace on
 * the factory lets classic TSX work without adding a competing global JSX
 * namespace when consumers use another automatic JSX library.
 */
export namespace dom {
  /** JSX namespace resolved by TypeScript when `jsxFactory` is `dom`. */
  export namespace JSX {
    export type Element = maybePromise<DOM>;
    type IntrinsicAttributeMap = ElementAttributes & SVGAttributes;
    export interface IntrinsicElements
      extends IntrinsicRefAttributes<IntrinsicAttributeMap> {}
  }
}

export const frag = async (_attr: DOMAttr, ...ctx: DOMContext[]): Promise<DOM> =>
  new DOM("", {}, ctx);
