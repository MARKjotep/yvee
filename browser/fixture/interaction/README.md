# T022 browser fixture

`client.ts` is bundled as an in-memory IIFE by `browser/fixture/server.ts` and
served at `/interaction.js`. The Playwright spec loads that route into the live
browser page. It constructs the form and SVG through `dom()` and `renderDom()`,
then stages the returned Yvee bindings on the parsed nodes. The Playwright Node
runner does not need a Bun global.
