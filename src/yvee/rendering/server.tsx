import { snapshotData } from "./request";
import { validateAttribute, inlineContent } from "@/dom/render/trust.dom";
import { Idm } from "@/dom/render/idm.dom";
import { State } from "@/core/core.core";
import { DisposalScope } from "@/core/disposal.core";
import type { DOMContext } from "@/dom/render/contracts.dom";
import { DOM, dom } from "@/dom/render/node.dom";
import { renderDomWithBudget } from "@/dom/render/render.dom";
import { OutputBudget } from "@/dom/render/output-budget.dom";
import type { Layout } from "../app/types";
import { combineHead } from "./head/config";
import { renderHeadElements } from "./head/elements";
import { resolveHeadAssets } from "./head/asset";
import type { HeadConfig } from "./head/config";
import type { Guard } from "../guards";
import { loadPage, type PageLoad } from "../client/load-page";
import { FailurePage, type Page } from "../pages/page";
import type { YveeURL } from "../routing/path";
import { fromURLParts, toURL } from "../routing/path";
import type { Constructor, RouteBook } from "../routing/routes";
import type { maybePromise } from "@/utils";
import { renderJSONScript, renderJSONScriptBounded } from "@/dom/render/trust.dom";
import { escapeHTML } from "@/dom/render/escape.dom";
import { writeEscapedHTML } from "@/dom/render/escape.dom";
import { resolveHeadSeo } from "./head/seo";

export interface ServerRequest<TData> {
  /** URL used to select the page for this render. */
  url: string | URL | YveeURL;
  /** Request data exposed to the page and its fetch method. */
  data?: TData;
  /** Error status to render through the registered error page. */
  error?: number;
  /** Unique per response; pass the same value to the client mount. */
  nonce?: string;
  /** Abort signal for request-bound page loading and data creation. */
  signal?: AbortSignal;
}

/** HTML and the HTTP status produced by a server render. */
export interface ServerStatusResult {
  html: string;
  status: number;
  /** Present only when a guard stopped the requested page; currently `"guard-stop"`. */
  reason?: string;
}

export interface ServerDataContext<TData> extends ServerRequest<TData> {
  signal: AbortSignal;
  /** Register resources acquired by dataFactory; runs on success, failure or abort. */
  onDispose(cleanup: () => void | Promise<void>): void;
}

export interface ServerOptions<TData extends Record<string, unknown>> {
  id?: string;
  class?: string | string[];
  data?: TData;
  /** Return fresh request-owned mutable data/services. Plain data inputs are frozen snapshots. */
  dataFactory?: (context: ServerDataContext<TData>) => TData | Promise<TData>;
  /** Inclusive limit for the complete uncompressed UTF-8 HTML document. */
  maxOutputBytes?: number;
}

export interface ServerRenderer<TData extends Record<string, unknown>> {
  /** Render a request and return its HTML document. */
  (request: ServerRequest<TData>): Promise<string>;
  withStatus(request: ServerRequest<TData>): Promise<ServerStatusResult>;
}

export interface ServerRenderContext<TData extends Record<string, unknown>> {
  id: string;
  defaults: HeadConfig;
  routes: RouteBook;
  errors: Map<number, Constructor<Page>>;
  guards: Guard<any, any, any>[];
  data: TData;
  layout?: Layout;
  app: unknown;
}

export function createServerRenderer<TData extends Record<string, unknown>>(
  context: ServerRenderContext<TData>,
  options: ServerOptions<TData> = {},
): ServerRenderer<TData> {
  if (options.maxOutputBytes !== undefined && (!Number.isSafeInteger(options.maxOutputBytes) || options.maxOutputBytes <= 0)) {
    throw new RangeError("maxOutputBytes must be a positive safe integer");
  }
  const id = options.id ?? context.id;

  const withStatus = async (request: ServerRequest<TData>) => {
    const { url: input, data, error, nonce } = request;
    const url = toYveeURL(input);
    const signal = request.signal ?? new AbortController().signal;
    const cleanups: (() => void | Promise<void>)[] = [];
    const budget = options.maxOutputBytes === undefined ? undefined : new OutputBudget(options.maxOutputBytes);
    let failure: unknown;
    let failed = false;
    let reason: string | undefined;
    try {
      signal.throwIfAborted();
      const input = data ?? options.data ?? context.data;
      const payload = options.dataFactory
        ? await options.dataFactory({ ...request, signal, onDispose: cleanup => { cleanups.push(cleanup); } })
        : snapshotData(input);
      signal.throwIfAborted();
      let loaded = await resolvePage(context, url, payload, error, signal);
      if (loaded.kind === "stop") {
        reason = "guard-stop";
        // A guard stop is a 403. Skip global guards for the error page so the
        // same rejection cannot suppress it; error-page guards still apply.
        loaded = await resolvePage({ ...context, guards: [] }, url, payload, 403, signal);
        if (loaded.kind === "stop") {
          const page = new FailurePage();
          page.status = 403;
          loaded = { kind: "ready", status: 403, body: [page.body()], head: {}, url };
        }
      }
      if (loaded.dispose) cleanups.push(loaded.dispose);
      const layoutResources = new DisposalScope();
      cleanups.push(() => layoutResources.dispose());
      const head = {
        ...combineHead(context.defaults, loaded.head),
        lang: loaded.page?.lang ?? context.defaults.lang,
      };
      const body = await renderBody(loaded.body, context.layout, layoutResources, options.class, id, nonce, budget, signal);
      const status = loaded.status;
      const html = await renderDocument(
        body,
        head,
        id,
        status,
        nonce,
        payload,
        options.dataFactory ? input : undefined,
        budget,
        signal,
      );
      signal.throwIfAborted();
      return { html, status, ...(reason === undefined ? {} : { reason }) };
    } catch (error) {
      // Cancellation observed at a render boundary takes precedence over a
      // concurrent output overflow; cleanup still runs before rejection.
      failure = signal.aborted ? signal.reason : error;
      failed = true;
      throw failure;
    } finally {
      const errors: unknown[] = [];
      for (const cleanup of cleanups.reverse()) {
        try { await cleanup(); } catch (error) { errors.push(error); }
      }
      if (errors.length) throw new AggregateError(failed ? [failure, ...errors] : errors, "SSR request cleanup failed.");
    }
  };
  return Object.assign(
    async (request: ServerRequest<TData>) => (await withStatus(request)).html,
    { withStatus },
  );
}

async function resolvePage<TData extends Record<string, unknown>>(
  context: ServerRenderContext<TData>,
  initialURL: YveeURL,
  data: TData,
  error: number | undefined,
  signal: AbortSignal,
): Promise<Extract<PageLoad, { kind: "ready" | "stop" }>> {
  let url = initialURL;

  for (let redirects = 0; redirects <= 10; redirects++) {
    const result = await loadPage({
      app: context.app,
      routes: context.routes,
      globalGuards: context.guards,
      errors: context.errors,
      ...(error === undefined ? {} : { error }),
      url,
      data,
      signal,
    });

    if (result.kind !== "redirect") return result;
    if (redirects === 10) throw new Error("Yvee redirect limit exceeded during server rendering.");
    error = undefined;
    url = toURL(result.to);
  }

  throw new Error("Yvee redirect limit exceeded during server rendering.");
}

async function renderBody(
  body: unknown[],
  layout: Layout | undefined,
  resources: DisposalScope,
  className: string | string[] | undefined,
  id: string,
  nonce?: string,
  budget?: OutputBudget,
  signal?: AbortSignal,
) {
  const root = State<unknown[]>(body);
  const content: maybePromise<DOMContext> = layout ? await layout(root, { resources }) : root;
  signal?.throwIfAborted();
  const tree = content instanceof DOM
    ? content
    : <main class={className}>{content}</main>;

  return (await renderDomWithBudget(tree, new Idm(id, 0, nonce), budget, signal)).ctx;
}

async function renderDocument(
  body: string,
  head: HeadConfig,
  id: string,
  status: number,
  nonce: string | undefined,
  data: unknown,
  fallback?: unknown,
  budget?: OutputBudget,
  signal?: AbortSignal,
) {
  // SSR head nodes use a stable owner because the browser app may generate a
  // different runtime ID when it hydrates this document.
  const headParts = await renderHead(head, "root", nonce, budget, signal);
  const bootstrap = renderBootstrap(data, nonce, fallback, id, budget);
  const chunks = [
    "<!doctype html>",
    `<html lang="${escapeAttribute(head.lang ?? "en")}">`,
    "<head>",
    ...headParts,
    bootstrap,
    "</head>",
    `<body id="${escapeAttribute(id)}"${status >= 400 ? ` data-error="${Number(status)}"` : ""}>${body}</body>`,
    "</html>",
  ];
  // Body, head nodes and bootstrap were reserved at their own serialization
  // boundaries. Charge only the enclosing document syntax here.
  for (const chunk of [
    chunks[0]!,
    chunks[1]!,
    "<head>", "</head>",
    `<body id="${escapeAttribute(id)}"${status >= 400 ? ` data-error="${Number(status)}"` : ""}>`,
    "</body>", "</html>",
  ]) budget?.reserveSpan(chunk);
  const html = chunks.join("");
  budget?.finish();
  return html;
}

function renderBootstrap(data: unknown, nonce: string | undefined, fallback: unknown, owner: string, budget?: OutputBudget) {
  const options = { id: "ssr", owner, ...(nonce === undefined ? {} : { nonce }) };
  try {
    return budget ? renderJSONScriptBounded(data, options, budget) : renderJSONScript(data, options);
  } catch (error) {
    // dataFactory results may own request services that cannot cross to the
    // browser. Fall back to the request input, then omit the bootstrap data.
    if (fallback === undefined || !(error instanceof TypeError)) throw error;
    try {
      return budget ? renderJSONScriptBounded(fallback, options, budget) : renderJSONScript(fallback, options);
    } catch (fallbackError) {
      if (!(fallbackError instanceof TypeError)) throw fallbackError;
      return "";
    }
  }
}

async function renderHead(head: HeadConfig, owner: string, nonce?: string, budget?: OutputBudget, signal?: AbortSignal): Promise<string[]> {
  head = await resolveHeadSeo(head);
  head = resolveHeadAssets(head);
  const parts: string[] = [];

  const base = head.base?.at(-1);
  if (base) parts.push(renderHeadElement("base", base, owner, budget, undefined, false));
  if (head.description) {
    parts.push(renderHeadElement("meta", {
      name: "description",
      content: head.description,
    }, owner, budget, undefined, false));
  }
  for (const meta of head.meta ?? []) {
    parts.push(renderHeadElement("meta", meta, owner, budget, undefined, false));
  }
  for (const script of head.script ?? []) {
    const { body, ...attrs } = script;
    parts.push(renderHeadElement("script", { ...attrs, ...(nonce === undefined ? {} : { nonce }) }, owner, budget, inlineContent("script", body)));
  }
  for (const src of asArray(head.js)) {
    parts.push(renderHeadElement("script", { src, ...(nonce === undefined ? {} : { nonce }) }, owner, budget));
  }
  if (head.title) parts.push(renderHeadElement("title", {}, owner, budget, head.title, true));
  if (head.style) {
    parts.push(renderHeadElement("style", { ...(nonce === undefined ? {} : { nonce }) }, owner, budget, inlineContent("style", head.style)));
  }
  for (const link of head.link ?? []) {
    parts.push(renderHeadElement("link", link, owner, budget, undefined, false));
  }
  for (const href of asArray(head.css)) {
    parts.push(renderHeadElement("link", { rel: "stylesheet", href }, owner, budget, undefined, false));
  }

  if (head.elements?.length) {
    parts.push((await renderHeadElements(head.elements, owner, `${owner}:h`, nonce, budget, signal)).ctx);
  }

  return parts;
}

function renderHeadElement(
  tag: string,
  attributes: Record<string, string | boolean>,
  owner: string,
  budget?: OutputBudget,
  content?: string,
  escapedContent = false,
) {
  const marked: Record<string, string | boolean> = {
    ...attributes,
    "data-yv": owner,
  };
  const output: string[] = [];
  const append = (span: string) => { budget?.reserveSpan(span); output.push(span); };
  append(`<${tag}`);
  for (const [name, value] of Object.entries(marked)) {
    validateAttribute(name, value);
    if (value === false) continue;
    append(` ${name}`);
    if (value === true) continue;
    append('="');
    writeEscapedHTML(value, append);
    append('"');
  }
  append('>');
  if (content !== undefined) {
    if (escapedContent) writeEscapedHTML(content, append);
    else append(content);
  }
  if (!new Set(["base", "meta", "link"]).has(tag)) append(`</${tag}>`);
  return output.join("");
}

const escapeAttribute = escapeHTML;
function asArray(value: string | string[] | undefined) {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

function toYveeURL(value: string | URL | YveeURL): YveeURL {
  if (typeof value === "string" || value instanceof URL) return toURL(value);
  return fromURLParts(value.path, value.search, value.hash);
}
