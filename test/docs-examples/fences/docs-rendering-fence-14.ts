// @docs-example source=docs/rendering.md fence=14 part=main
// @docs-example-body-start
import DOMPurify from "dompurify";

const formattingTags = ["p", "strong", "em", "ul", "ol", "li", "blockquote", "br", "code"];

function appendRichText(host: HTMLDivElement, source: string) {
  const fragment = DOMPurify.sanitize(source, {
    ALLOWED_TAGS: formattingTags,
    ALLOWED_ATTR: [],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    RETURN_DOM_FRAGMENT: true,
  });
  host.append(fragment);
}
// @docs-example-body-end

void appendRichText;
