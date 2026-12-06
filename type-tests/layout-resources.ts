import type { Layout, LayoutContext } from "yvee";
import type { Layout as BrowserLayout, LayoutContext as BrowserContext } from "yvee/browser";
import type { Layout as ServerLayout, LayoutContext as ServerContext } from "yvee/server";

const oneArgument: Layout = content => content;
const twoArguments: Layout = (content, context) => {
  context.resources.defer(() => {});
  return content;
};
const browser: BrowserLayout = twoArguments;
const server: ServerLayout = oneArgument;
const contexts: [LayoutContext, BrowserContext, ServerContext] = null as never;
void [browser, server, contexts];
