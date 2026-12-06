# Yvee 0.2.2 release notes

## Navigation and layout

- `Page.pageWillLeave(context)` can allow, stop or redirect an in-app route
  request before destination guards run. The hook covers intercepted links,
  app navigation and direct URL-state requests. Native Back and Forward use
  the existing `popstate` flow. [Routing guide](routing.md#guarding-departure-from-a-page).
- Full-route navigation publishes the URL, body and head at commit. If your
  app reads the URL immediately after `navigate()` or `replace()`, observe
  `app.url` or wait for the route to settle. Until acceptance, those calls
  leave the outgoing route and browser address in place.
- Layout callbacks can use `context.resources` from the second argument to own
  subscriptions and cleanup. The scope lasts for one SSR request or one
  browser mount. One-argument layouts continue to work. [Rendering guide](rendering.md).

## Fixes and application guidance

- WebSocket retry budgets reset after a successful open. The retry predicate
  can stop a reconnect, and a path can load a fresh controller after terminal
  disposal. [WebSocket guide](data.md).
- `Seo` accepts string theme colors during SSR and supports
  `twitterCreator`. An active region view's canonical takes precedence over
  its chrome canonical. Hydration reuses an unchanged managed base element,
  avoiding repeated WebKit `base-uri` CSP violations. [SEO guide](seo.md).
- TSX covers more standard HTML and SVG attributes. Dynamic `DOMAttr` bags
  accept `Record<string, unknown>`. `buildReturnTo` validates its input and
  `readReturnTo` preserves legal encoded slashes. [Rendering guide](rendering.md) ·
  [Routing guide](routing.md).
- The storage guide explains optional persistence after a successful app
  operation. It also links an executable app-owned recipe for rechecking
  sessions across tabs. [Data guide](data.md).
