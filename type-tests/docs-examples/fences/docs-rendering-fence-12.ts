// @docs-example source=docs/rendering.md fence=12 part=main
// @docs-example-body-start
import DOMPurify from "dompurify";
import { Elem } from "yvee";

const formattingTags = ["p", "strong", "em", "ul", "ol", "li", "blockquote", "br", "code"];

function appendRichText(host: HTMLDivElement, source: string) {
  new Elem(host).insert("beforeend").sanitizedHTML(source, (value) =>
    DOMPurify.sanitize(value, {
      ALLOWED_TAGS: formattingTags,
      ALLOWED_ATTR: [],
      ALLOW_DATA_ATTR: false,
      ALLOW_ARIA_ATTR: false,
      RETURN_DOM_FRAGMENT: true,
    }),
  );
}
// @docs-example-body-end

void appendRichText;
