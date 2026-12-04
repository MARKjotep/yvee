type EventRoot = Document | DocumentFragment | Element;
type DelegateHandler<E extends Event> = (event: E, match: Element) => void;

/** Listen for matching descendants of a root, including ones added later. */
export function delegate<K extends keyof GlobalEventHandlersEventMap>(
  root: EventRoot,
  type: K,
  selector: string,
  handler: DelegateHandler<GlobalEventHandlersEventMap[K]>,
  options?: AddEventListenerOptions,
): () => void;
export function delegate(
  root: EventRoot,
  type: string,
  selector: string,
  handler: DelegateHandler<Event>,
  options?: AddEventListenerOptions,
): () => void;
export function delegate(
  root: EventRoot,
  type: string,
  selector: string,
  handler: DelegateHandler<any>,
  { once, ...options }: AddEventListenerOptions = {},
): () => void {
  const listener = (event: Event) => {
    for (const target of event.composedPath()) {
      if (target === root) break;
      if (!("nodeType" in target) || target.nodeType !== 1) continue;
      const element = target as Element;
      if (!element.matches(selector)) continue;
      if (once) stop();
      handler(event, element);
      break;
    }
  };
  const stop = () => root.removeEventListener(type, listener, options.capture);
  root.addEventListener(type, listener, options);
  return stop;
}
