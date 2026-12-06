# Managed SEO

`Seo` contributes validated route or application metadata to Yvee's document head. App defaults are declared with `app.head`; route-specific values are returned from a page's `head()` method. Route managed values replace app managed values for the same field.

```tsx
import { Seo } from "yvee";

export function ArticleHead() {
  return <Seo
  title="A Morning in the Glasshouse"
  description="Notes on light and seedlings."
  canonical="https://example.test/articles/glasshouse"
  image="https://example.test/cards/glasshouse.png"
  imageMetadata={{ width: 1200, height: 630, alt: "Seedlings in a glasshouse" }}
  type="article"
  locale="en_US"
  twitterSite="@example"
  themeColor={{ default: "#f5f2e8", dark: "#20231d" }}
  alternates={[{ hreflang: "en", href: "https://example.test/en/articles/glasshouse" }]}
  />;
}
```

`precedence` selects how managed title and description interact with ordinary `<title>` and description nodes. It defaults to `"mirror"`: the winning ordinary title and description stay visible and supply the Open Graph values, including app-level ordinary values when a route only supplies managed text. `"managed"` prefers managed values where present. `"page"` preserves ordinary page values and uses managed values only when an ordinary value is absent.

Image metadata applies to the effective image. A route image replaces an app image and its dimensions, type, and alt text; provide route metadata when those details describe the replacement. When an image resolves, Yvee emits both Open Graph and Twitter image URLs.

Canonical, image, and alternate URLs must be absolute credential-free HTTP(S) URLs. `index={false}` emits one `noindex` robots value. Theme colors accept a hex color or independent default, light, and dark slots. Alternate language keys use canonical language tags or `x-default`; route entries replace matching app entries.

`twitterSite` and `twitterCreator` accept @handles. Route values override app defaults independently; an omitted route value inherits its app default. Resolve card images in the app and pass an absolute `image` URL; omit it after a missing or failed lookup to use the app default.
