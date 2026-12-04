/** @experimental The event emitted for a committed browser page view. */
export interface SiteAnalyticsEvent {
  readonly name: "page_view";
  readonly eventId: string;
  readonly route: string;
  readonly previousRoute?: string;
  readonly source: "mount" | "navigation" | "history";
  readonly commitMs: number;
}

/** @experimental Receives one committed page-view event. */
export type SiteAnalyticsCallback = (
  event: SiteAnalyticsEvent,
) => void | Promise<void>;

/** @internal Private runtime receipt; pathname never reaches the callback. */
export interface CommittedRouteReceipt {
  readonly pathname: string;
  readonly route?: string;
  readonly source: SiteAnalyticsEvent["source"];
  readonly commitMs: number;
}

/** @internal Create one consumer for a single browser mount. */
export function createAnalyticsSink(
  getCallback: () => SiteAnalyticsCallback | undefined,
): (receipt: CommittedRouteReceipt) => void {
  let displayedPathname: string | undefined;
  let previousEligibleRoute: string | undefined;
  let previousReceiptEligible = false;

  return receipt => {
    const repeatedPath = previousReceiptEligible && displayedPathname === receipt.pathname;
    displayedPathname = receipt.pathname;
    previousReceiptEligible = receipt.route !== undefined;

    if (receipt.route === undefined || repeatedPath) return;
    const callback = getCallback();
    if (!callback) {
      previousEligibleRoute = receipt.route;
      return;
    }

    const event: SiteAnalyticsEvent = Object.freeze({
      name: "page_view",
      eventId: globalThis.crypto.randomUUID(),
      route: receipt.route,
      ...(previousEligibleRoute === undefined ? {} : { previousRoute: previousEligibleRoute }),
      source: receipt.source,
      commitMs: receipt.commitMs,
    });
    previousEligibleRoute = receipt.route;

    // Capture callback and event above at finalization time, then isolate both
    // synchronous throws and promise rejections outside awaited navigation.
    queueMicrotask(() => {
      try {
        void Promise.resolve(callback(event)).catch(() => {});
      } catch {
        // Analytics is observational and cannot fail a route commit.
      }
    });
  };
}
