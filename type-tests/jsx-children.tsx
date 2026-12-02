/** Consumer-style child types for the automatic Yvee JSX runtime. */
import type { DOMContext } from "yvee";

function Panel(_props: { label: string }, ...children: DOMContext[]) {
  return <section>{children}</section>;
}

const values: DOMContext = [
  "text",
  1,
  true,
  false,
  null,
  undefined,
  Promise.resolve("async"),
  ["nested", [2]],
  new Set(["one", "two"]),
  { label: "serialized object" },
  () => "rendered function",
];

export const acceptedChildren = (
  <>
    <div>{values}</div>
    <Panel label="typed component">
      <strong>Yvee DOM node</strong>
    </Panel>
  </>
);

const symbolChild = Symbol("unsupported");
const bigintChild = 1n;

// @ts-expect-error Symbols are outside DOMContext.
export const rejectedSymbolChild = <div>{symbolChild}</div>;

// @ts-expect-error Bigints are outside DOMContext.
export const rejectedBigintChild = <Panel label="unsupported">{bigintChild}</Panel>;

void acceptedChildren;
void rejectedSymbolChild;
void rejectedBigintChild;
