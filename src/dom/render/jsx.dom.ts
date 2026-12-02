import type { Elements } from "@/$/query.$";
import type { c_events } from "../attr/events.dom";

declare global {
  type events<T extends Elements = HTMLElement> = {
    [P in keyof GlobalEventHandlersEventMap]?:
      | ((this: T, e: GlobalEventHandlersEventMap[P]) => void)
      | undefined;
  } & c_events<T>;
}
