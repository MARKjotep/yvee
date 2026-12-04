// @docs-example source=docs/identity.md fence=1 part=main
// @docs-example-body-start
import type { DOMContext } from "yvee";

type Options = { theme: string };
function Panel(props: { options: Options }, ...children: DOMContext[]) {
  return <section data-theme={props.options.theme}>{children}</section>;
}

const options = { theme: "light" };
const panel = <Panel options={options}><p>Content</p></Panel>;
options.theme = "dark"; // the plain object changed; this does not rerender panel
// @docs-example-body-end

export {};
