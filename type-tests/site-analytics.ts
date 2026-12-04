import { Yvee, type SiteAnalyticsCallback, type SiteAnalyticsEvent } from "yvee";
import { BrowserYvee } from "yvee/browser";
import type { SiteAnalyticsCallback as BrowserAnalyticsCallback } from "yvee/browser";

const callback: SiteAnalyticsCallback = async event => {
  const name: "page_view" = event.name;
  const source: "mount" | "navigation" | "history" = event.source;
  const route: string = event.route;
  const id: string = event.eventId;
  const timing: number = event.commitMs;
  const previous: string | undefined = event.previousRoute;
  void [name, source, route, id, timing, previous];
};
const browserCallback: BrowserAnalyticsCallback = event => { void event.route; };

new Yvee().analytics(callback);
new BrowserYvee().analytics(browserCallback);

declare const event: SiteAnalyticsEvent;
// @ts-expect-error Page-view payloads are immutable.
event.route = "/raw/path";
// @ts-expect-error The public payload does not expose a URL or pathname.
event.pathname;
