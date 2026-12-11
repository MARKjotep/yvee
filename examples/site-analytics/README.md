# First-party site analytics with Yvee

This standalone sample connects Yvee's experimental `app.analytics(callback)`
page-view callback to the same-origin first-party collector. The browser build
contains only the Yvee app and adapter. Rossa hosts the app and collector; the
collector stores aggregate counts and event receipts in a private Bun SQLite
database.

## Run it

From the repository root:

```sh
YVEE_ANALYTICS_ENABLED=1 bun run examples/site-analytics/server.ts
```

Open `http://127.0.0.1:3873/`. The browser callback is registered only when
`YVEE_ANALYTICS_ENABLED=1` is set. Even then, the app sends nothing until the
visitor selects **Allow analytics delivery**. That choice is stored in
`localStorage` under `yvee.site-analytics.delivery`; the callback checks the
current value for every event, so **Disable analytics delivery** stops future
attempts immediately. With the environment flag omitted, there is no callback,
the collector is disabled, and no analytics database is created.

Set `YVEE_ANALYTICS_PORT` to change the local port. `YVEE_ANALYTICS_ORIGIN`
must match the origin used to open the app and defaults to
`http://127.0.0.1:<port>`. `YVEE_ANALYTICS_BASE_PATH=/journal` mounts the app and
its `/analytics` endpoint below `/journal`. `YVEE_ANALYTICS_DB` selects the
private database file; otherwise it is stored at
`examples/site-analytics/.data/analytics.sqlite`.

The Rossa host builds the browser entry with the Yvee CLI's shared Bun browser
preset and serves it from a temporary output directory. To build it without importing or starting the
server, call the exported build function:

```ts
import { buildClient } from "./examples/site-analytics/build-client";

const outputDirectory = await buildClient({ out: "/tmp/site-analytics-client" });
```

The build module returns the output directory and does not start Rossa. The
browser graph does not import the collector, Rossa, or `bun:sqlite`.

## Events and privacy

The callback receives the public page-view shape, including the concrete,
escaped pathname:

```ts
{
  name: "page_view",
  eventId: "<per-event UUID>",
  routePattern: "/articles/:slug",
  pathname: "/articles/caching",
  previousRoute: { routePattern: "/", pathname: "/" },
  source: "navigation",
  commitMs: 18
}
```

`previousRoute` is omitted when no previous successful route exists. `source`
is `mount`, `navigation`, or `history`; `commitMs` measures the browser commit
time. The declared route pattern intentionally groups `/articles/caching` and
`/articles/hydration` as `/articles/:slug`. The callback sees concrete paths;
this sample explicitly projects only `routePattern` and
`previousRoutePattern` into its transport envelope. Query strings, fragments,
referrers, visitor identifiers, and page data are not sent.

The adapter makes one best-effort same-origin JSON POST per event. It uses
`credentials: "omit"`, `referrerPolicy: "no-referrer"`, and
`redirect: "error"`. It queues no events and retries none: turning the live
preference off discards any event that has not yet been sent. The collector
validates the exact event shape and route allowlist, caps the request at 1 KiB,
deduplicates by event ID, and stores only aggregate route/day/timing counts and
receipts for 30 UTC days. This sample demonstrates explicit consent gating; an
application must choose its own consent text and deployment policy.

## App-owned business events

The **Signup event** and **Cart event** links demonstrate `signup_completed`
and `add_to_cart`. Their route components call the sample-owned
`emitCustomEvent()` helper in `custom-events/event-bridge.ts`; an
`observeCustomEvents()` adapter logs the typed payload in the browser console.
Replace that observer with the endpoint or provider your application chooses.
These custom events are not sent to the page-view collector.

Yvee's `app.analytics(callback)` remains the source of page-view events only.
Custom event names, properties, consent rules, persistence, and delivery belong
to the application. Keep payloads minimal and avoid secrets or personal data.
The page-view consent preference in this sample does not automatically define
a policy for custom business events.

## Reports

Use the operator CLI with the same database path configured for the server:

```sh
bun run examples/site-analytics/report.ts examples/site-analytics/.data/analytics.sqlite
```

The optional second argument selects a window from 1 to 30 days. Output is
JSON containing daily page views, top declared route patterns, p95 commit-time
buckets by event source, and separately counted host HTML GETs. These are
different measurements; page views should not be substituted for HTTP request
totals.

The collector implementation and its SQLite import remain server-only at
`examples/yvee-bun/site-analytics/collector.ts`. The sample uses Rossa for
hosting and Bun SQLite for persistence; it does not claim runtime event
accuracy. Live delivery and host behavior require the separate Rossa validation
pass.
