import type { Ref } from "@/core/ref.core";
import type { DOMEvents } from "./events.dom";

type NativeElementForTag<Tag extends PropertyKey> = Tag extends keyof HTMLElementTagNameMap
  ? Tag extends keyof SVGElementTagNameMap
    ? HTMLElementTagNameMap[Tag] | SVGElementTagNameMap[Tag]
    : HTMLElementTagNameMap[Tag]
  : Tag extends keyof SVGElementTagNameMap
    ? SVGElementTagNameMap[Tag]
    : never;

type NativeRefForTag<Tag extends PropertyKey> = Tag extends keyof HTMLElementTagNameMap
  ? Tag extends keyof SVGElementTagNameMap
    ? Ref<HTMLElementTagNameMap[Tag]> | Ref<SVGElementTagNameMap[Tag]>
    : Ref<HTMLElementTagNameMap[Tag]>
  : Tag extends keyof SVGElementTagNameMap
    ? Ref<SVGElementTagNameMap[Tag]>
    : never;

/**
 * Narrows refs for known native intrinsic tags while preserving the original
 * attribute shape for framework and custom tags without a DOM tag mapping.
 */
export type IntrinsicRefAttributes<Attributes extends object> = {
  [Tag in keyof Attributes]: Tag extends keyof HTMLElementTagNameMap | keyof SVGElementTagNameMap
    ? Omit<Attributes[Tag], "ref" | "on"> & {
        ref?: NativeRefForTag<Tag> | undefined;
        on?: DOMEvents<NativeElementForTag<Tag>> | undefined;
      }
    : Attributes[Tag];
};
