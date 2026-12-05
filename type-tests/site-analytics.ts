import { Yvee, type SiteAnalyticsCallback, type SiteAnalyticsEvent } from "yvee";
import { BrowserYvee } from "yvee/browser";
import type { SiteAnalyticsCallback as BrowserAnalyticsCallback } from "yvee/browser";

const callback: SiteAnalyticsCallback = async event => {
  const name: "page_view" = event.name;
  const source: "mount" | "navigation" | "history" = event.source;
  const route: string = event.routePattern;
  const pathname: string = event.pathname;
  const id: string = event.eventId;
  const timing: number = event.commitMs;
  const previous: Readonly<{ routePattern: string; pathname: string }> | undefined = event.previousRoute;
  void [name, source, route, pathname, id, timing, previous];
};
const browserCallback: BrowserAnalyticsCallback = event => { void event.routePattern; };

new Yvee().analytics(callback);
new BrowserYvee().analytics(browserCallback);

declare const event: SiteAnalyticsEvent;
// @ts-expect-error Page-view payloads are immutable.
event.routePattern = "/raw/path";
