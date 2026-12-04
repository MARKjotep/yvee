/** App-owned example event shape. Yvee's analytics callback remains page-view-only. */
export type CustomAnalyticsEvent = {
  name: "signup_completed" | "add_to_cart";
  properties: Record<string, string | number | boolean>;
  occurredAt: string;
};

const eventName = "site-analytics:custom-event";

/** Dispatch a business event for this app's own provider adapter to observe. */
export function emitCustomEvent(
  name: CustomAnalyticsEvent["name"],
  properties: CustomAnalyticsEvent["properties"],
): void {
  const event: CustomAnalyticsEvent = {
    name,
    properties,
    occurredAt: new Date().toISOString(),
  };
  window.dispatchEvent(new CustomEvent<CustomAnalyticsEvent>(eventName, { detail: event }));
}

/** Connect the app-owned event stream to a provider or application endpoint. */
export function observeCustomEvents(
  handler: (event: CustomAnalyticsEvent) => void,
): () => void {
  const listener = (event: Event) => {
    handler((event as CustomEvent<CustomAnalyticsEvent>).detail);
  };
  window.addEventListener(eventName, listener);
  return () => window.removeEventListener(eventName, listener);
}
