import type { Elements } from "@/core/util/element.core";
import type { c_events } from "../attr/events.dom";

declare global {
  type events<T extends Elements = HTMLElement> = {
    [P in keyof GlobalEventHandlersEventMap]?:
      | ((this: T, e: GlobalEventHandlersEventMap[P]) => void)
      | undefined;
  } & c_events<T>;
}
