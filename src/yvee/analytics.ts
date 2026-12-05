/** @experimental The event emitted for a committed browser page view. */
export interface SiteAnalyticsEvent {
  readonly name: "page_view";
  readonly eventId: string;
  readonly routePattern: string;
  readonly pathname: string;
  readonly previousRoute?: Readonly<{ routePattern: string; pathname: string }>;
  readonly source: "mount" | "navigation" | "history";
  readonly commitMs: number;
}

/** @experimental Receives one committed page-view event. */
export type SiteAnalyticsCallback = (
  event: SiteAnalyticsEvent,
) => void | Promise<void>;

/** @internal Private runtime receipt. */
export interface CommittedRouteReceipt {
  readonly pathname: string;
  readonly routePattern?: string;
  readonly source: SiteAnalyticsEvent["source"];
  readonly commitMs: number;
}

/** @internal Create one consumer for a single browser mount. */
export function createAnalyticsSink(
  getCallback: () => SiteAnalyticsCallback | undefined,
): (receipt: CommittedRouteReceipt) => void {
  let displayedPathname: string | undefined;
  let previousEligibleRoute: Readonly<{ routePattern: string; pathname: string }> | undefined;
  let previousReceiptEligible = false;

  return receipt => {
    const repeatedPath = previousReceiptEligible && displayedPathname === receipt.pathname;
    displayedPathname = receipt.pathname;
    previousReceiptEligible = receipt.routePattern !== undefined;

    if (receipt.routePattern === undefined || repeatedPath) return;
    const currentPathname = receipt.pathname.split(/[?#]/, 1)[0] ?? "";
    const currentRoute = Object.freeze({ routePattern: receipt.routePattern, pathname: currentPathname });
    const callback = getCallback();
    if (!callback) {
      previousEligibleRoute = currentRoute;
      return;
    }

    const event: SiteAnalyticsEvent = Object.freeze({
      name: "page_view",
      eventId: globalThis.crypto.randomUUID(),
      routePattern: receipt.routePattern,
      pathname: currentPathname,
      ...(previousEligibleRoute === undefined ? {} : { previousRoute: previousEligibleRoute }),
      source: receipt.source,
      commitMs: receipt.commitMs,
    });
    previousEligibleRoute = currentRoute;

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
