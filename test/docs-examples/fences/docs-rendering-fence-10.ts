// @docs-example source=docs/rendering.md fence=10 part=main
import type { DOM } from "yvee";
// @docs-example-body-start
type HeadConfig = {
  lang?: string;
  base?: Record<string, string | boolean>[];
  title?: string;
  style?: string;
  description?: string;
  meta?: Record<string, string | boolean>[];
  link?: Record<string, string | boolean>[];
  script?: (Record<string, string | boolean> & { body?: string })[];
  css?: string | string[];
  js?: string | string[];
  elements?: DOM[];
};
// @docs-example-body-end

export {};
