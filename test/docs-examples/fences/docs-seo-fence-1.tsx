// @docs-example source=docs/seo.md fence=1 part=main
// @docs-example-body-start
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
// @docs-example-body-end

export {};
