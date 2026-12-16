import { validateAttribute, inlineContent } from "@/dom/render/trust.dom";
import { Wizard } from "@/dom/render/oz.dom";
import type { RendererDeliveryGate } from "@/core/state/renderer-binding.core";
import type { RendererBindingGeneration } from "@/dom/render/route-ownership.dom";
import type { RenderedDOM } from "@/dom/dom.dom";
import { resolveHeadAssets } from "./asset";
import { asArray, type HeadConfig } from "./config";
import { renderHeadElements } from "./elements";
import { captureConnectedStyle, isRequiredStylesheet, restoreConnectedStyle, setConnectedStyle, StylesheetLoadError, waitForStylesheets, type ConnectedStyleState } from "./stylesheets";
import { resolveHeadSeo } from "./seo";

export { StylesheetLoadError } from "./stylesheets";

type TitleOwner = {
  previousTitle: string;
  previousOwner: TitleOwner | undefined;
  previousTitleNode: HTMLTitleElement | undefined;
};

let activeTitleOwner: TitleOwner | undefined;

type LanguageOwner = {
  previousLanguage: string | null;
  previousOwner: LanguageOwner | undefined;
  language: string | undefined;
};
let activeLanguageOwner: LanguageOwner | undefined;

/**
 * Managed `<base>` ownership. WebKit enforces CSP `base-uri` when a base
 * element is inserted, so a head that resolves to the same effective href as
 * the current first base adopts that node instead of replacing it. The host
 * list keeps shared nodes alive until every head that refers to them has
 * released ownership; rollbacks restore the previous owner rather than
 * dropping the base.
 */
type BaseOwnership = {
  scope: string | undefined;
  hosts: string[];
  managed: boolean;
};
const baseOwnership = new WeakMap<HTMLBaseElement, BaseOwnership>();

/** `"app-id-r3-h7"` -> `"app-id"`; app ids may themselves contain dashes. */
function headOwnerScope(owner: string | null): string | undefined {
  return /^(.*)-r\d+-h\d+$/.exec(owner ?? "")?.[1];
}

function adoptableBase(node: HTMLBaseElement, scope: string | undefined): boolean {
  const entry = baseOwnership.get(node);
  if (entry) return entry.scope === scope;
  const nodeOwner = node.getAttribute("data-yv");
  // SSR bootstrap bases use the stable "root" owner; an untagged base is
  // authored markup and stays untouched by cleanup.
  if (nodeOwner === null || nodeOwner === "root") return true;
  return scope !== undefined && headOwnerScope(nodeOwner) === scope;
}

function resolveDocumentHref(raw: string, documentURL: string): string {
  try {
    return new URL(raw, documentURL).href;
  } catch {
    return raw;
  }
}

function baseHref(node: HTMLBaseElement, documentURL: string): string {
  const raw = node.getAttribute("href");
  return raw === null ? documentURL : resolveDocumentHref(raw, documentURL);
}

function releaseBaseNode(node: HTMLBaseElement, owner: string) {
  const entry = baseOwnership.get(node);
  if (!entry) {
    node.remove();
    return;
  }
  const index = entry.hosts.indexOf(owner);
  if (index >= 0) entry.hosts.splice(index, 1);
  if (entry.hosts.length) {
    if (entry.managed) node.setAttribute("data-yv", entry.hosts[entry.hosts.length - 1]!);
    return;
  }
  baseOwnership.delete(node);
  if (entry.managed) node.remove();
}

export type HeadCleanup = (() => void) & {
  ready: Promise<void>;
  activate(): Promise<void>;
  cancel(): void;
};

/** Private two-phase operations used only by RouteView's paired commit. */
export type StagedHeadCleanup = HeadCleanup & {
  install(): void;
  bind(isCurrent?: () => boolean, gate?: RendererDeliveryGate): Promise<void>;
  finalize(): void;
  capturePrevious(): void;
  suspend(): void;
  resume(): void;
};

export function applyHead(
  config: HeadConfig,
  owner: string,
  options: {
    keepExisting?: boolean;
    deferTitle?: boolean;
    /** Set only when an accepted outgoing view can remain on screen on failure. */
    hasAcceptedView?: boolean;
    idSeed?: string;
    nonce?: string;
    documentLanguage?: string | undefined;
    /** App id used to distinguish same-app base ownership from nested apps. */
    baseScope?: string;
  } = {},
): HeadCleanup {
  if (typeof document === "undefined") {
    return Object.assign(() => {}, {
      ready: Promise.resolve(),
      async activate() {},
      cancel() {},
    });
  }

  const previousTitleNode = () => Array.from(document.head.querySelectorAll("title")).at(-1) as HTMLTitleElement | undefined;
  const titleOwner: TitleOwner = {
    previousTitle: document.title,
    previousOwner: activeTitleOwner,
    previousTitleNode: previousTitleNode(),
  };
  let title = config.title ?? "";
  const nodes: HTMLElement[] = [];
  // Route preparation may load inert stylesheets, but visible metadata and
  // executable resources stay detached until the synchronous route cutover.
  const deferredNodes: HTMLElement[] = [];
  const deferredScripts: HTMLElement[] = [];
  const authoredScripts = new Set<HTMLElement>();
  let suspendedNodes: Array<{ node: HTMLElement; parent: Node; next: Node | null }> | undefined;
  const stagedCssAttributes = new Map<HTMLElement, string | null>();
  let dynamicTitle: HTMLTitleElement | undefined;
  let renderedHead: RenderedDOM | undefined;
  let managedBinding: RendererBindingGeneration | undefined;
  const stylesheetWaits: ReturnType<typeof waitForStylesheets>[] = [];
  const retainStyles = options.deferTitle === true && options.hasAcceptedView === true && config.stylesheetFailure !== "continue";
  let rejectStylesheet: ((error: StylesheetLoadError) => void) | undefined;
  const requiredStylesFailed = retainStyles
    ? new Promise<never>((_resolve, reject) => { rejectStylesheet = reject; })
    : undefined;
  let stylesheetWaitsCancelled = false;
  const cancelStylesheetWaits = () => {
    stylesheetWaitsCancelled = true;
    stylesheetWaits.forEach(wait => wait.cancel());
  };
  const connectedStyles: ConnectedStyleState[] = [];
  const styleObservers: Array<{ observer?: MutationObserver; node: HTMLStyleElement | HTMLLinkElement; load?: () => void }> = [];
  let stylesSuspended = false;
  let activated = !options.deferTitle;
  let titleManaged = false;
  const languageRoot = typeof document.documentElement?.getAttribute === "function"
    ? document.documentElement
    : undefined;
  const languageOwner: LanguageOwner = {
    previousLanguage: languageRoot?.getAttribute("lang") ?? null,
    previousOwner: activeLanguageOwner,
    language: options.documentLanguage,
  };
  let languageManaged = false;
  let cancelled = false;
  const claimTitle = (captureCurrent = true) => {
    if (!titleManaged) {
      if (captureCurrent) {
        titleOwner.previousTitle = document.title;
        titleOwner.previousTitleNode = previousTitleNode();
        titleOwner.previousOwner = activeTitleOwner;
      }
    }
    titleManaged = true;
    activeTitleOwner = titleOwner;
  };
  const installTitle = (node: HTMLTitleElement) => {
    const titles = Array.from(document.head.querySelectorAll("title"));
    titles.forEach(existing => {
      if (existing !== node && (existing as HTMLTitleElement).dataset.yv === owner) existing.remove();
    });
    node.dataset.yv = owner;
    document.head.insertBefore(node, document.head.querySelector("title"));
    if (!nodes.includes(node)) nodes.push(node);
    dynamicTitle = node;
  };
  const stageStyle = (node: HTMLElement) => {
    if (activated) return;
    stagedCssAttributes.set(node, node.getAttribute("media"));
    node.setAttribute("media", "not all");
  };
  const stageStylesheet = (link: HTMLLinkElement) => {
    const required = retainStyles && isRequiredStylesheet(link);
    stageStyle(link);
    if (stylesheetWaitsCancelled || (retainStyles && !required)) return;
    const wait = waitForStylesheets([link]);
    stylesheetWaits.push(wait);
    if (required) void wait.ready.then(([outcome]) => {
      if (!stylesheetWaitsCancelled && (outcome === "error" || outcome === "deadline")) {
        rejectStylesheet?.(new StylesheetLoadError(outcome));
      }
    });
  };
  const isStylesheet = (rel: unknown) => typeof rel === "string" &&
    (rel.toLowerCase() === "stylesheet" || (retainStyles && rel.toLowerCase().split(/\s+/).includes("stylesheet")));
  if (activated && config.title !== undefined) {
    claimTitle(false);
  }

  const append = (tag: string, attrs: Record<string, unknown>, before?: Node | null) => {
    // External scripts execute when inserted. Keep an existing script instead
    // of replacing it during hydration or a route transition.
    if (tag === "script" && typeof attrs.src === "string") {
      const src = new URL(attrs.src, document.baseURI).href;
      const type = String(attrs.type ?? "").toLowerCase();
      const existing = Array.from(document.head.querySelectorAll<HTMLScriptElement>("script[src]"))
        .find(script => script.src === src && script.type.toLowerCase() === type);
      if (existing) return undefined;
    }

    const node = document.createElement(tag);

    for (const [key, value] of Object.entries(attrs)) {
      if (key === "body" || value === undefined) continue;
      validateAttribute(key, value);
      if (typeof value === "boolean") node.toggleAttribute(key, value);
      else node.setAttribute(key, String(value));
    }

    const stylesheet = tag === "link" && isStylesheet(attrs.rel);
    if (stylesheet) stageStylesheet(node as HTMLLinkElement);
    else if (tag === "style") stageStyle(node);

    if ((tag === "script" || tag === "style") && options.nonce !== undefined) node.setAttribute("nonce", options.nonce);
    node.dataset.yv = owner;
    if (tag === "script" && attrs.body) node.textContent = inlineContent("script", attrs.body);
    if (options.deferTitle && tag === "script") { deferredScripts.push(node); authoredScripts.add(node); }
    else if (options.deferTitle && !stylesheet && tag !== "style") deferredNodes.push(node);
    else document.head.insertBefore(node, before ?? null);
    nodes.push(node);
    return node;
  };

  const ownerIdSeed = options.idSeed ?? `${owner}:h`;
  const ready = (async () => {
    config = await resolveHeadSeo(config);
    if (cancelled) return;
    config = resolveHeadAssets(config);
    title = config.title ?? "";
    if (!options.keepExisting) removeHeadElements(owner);
    if (activated && config.title !== undefined) {
      const titleNode = document.createElement("title");
      titleNode.textContent = title;
      installTitle(titleNode);
    }

    const base = config.base?.at(-1);
    if (base) {
      const targetHref = typeof base.href === "string" ? base.href : undefined;
      const firstBase = document.head.querySelector<HTMLBaseElement>("base");
      const documentURL = typeof document.URL === "string" ? document.URL : document.baseURI;
      // Keep an existing base with the same effective href. WebKit reports a
      // CSP `base-uri` violation for a dynamic base insertion even when the
      // href is unchanged, so the managed base must be idempotent.
      const reusable = firstBase !== null && targetHref !== undefined &&
        baseHref(firstBase, documentURL) === resolveDocumentHref(targetHref, documentURL) &&
        adoptableBase(firstBase, options.baseScope);
      if (reusable) {
        const entry = baseOwnership.get(firstBase);
        if (entry) {
          if (!entry.hosts.includes(owner)) entry.hosts.push(owner);
          if (entry.managed) firstBase.setAttribute("data-yv", owner);
        } else {
          const nodeOwner = firstBase.getAttribute("data-yv");
          baseOwnership.set(firstBase, { scope: options.baseScope, hosts: [owner], managed: nodeOwner !== null });
          if (nodeOwner !== null) firstBase.setAttribute("data-yv", owner);
        }
        for (const [key, value] of Object.entries(base)) {
          if (key === "body" || key === "href" || key === "data-yv" || value === undefined) continue;
          validateAttribute(key, value);
          if (typeof value === "boolean") firstBase.toggleAttribute(key, value);
          else if (firstBase.getAttribute(key) !== String(value)) firstBase.setAttribute(key, String(value));
        }
        if (!nodes.includes(firstBase)) nodes.push(firstBase);
      } else {
        document.head.querySelectorAll("base").forEach(node => {
          if (node.getAttribute("data-yv") === owner) node.remove();
        });
        // The first base element controls URL resolution. Put the newest active
        // owner first; cleanup then reveals the previous owner's base again.
        const created = append("base", base, document.head.querySelector("base"));
        if (created) {
          baseOwnership.set(created as HTMLBaseElement, { scope: options.baseScope, hosts: [owner], managed: true });
        }
      }
    }
    if (config.description) {
      append("meta", { name: "description", content: config.description });
    }
    for (const meta of config.meta ?? []) append("meta", meta);
    for (const link of config.link ?? []) append("link", link);

    const cssHrefs = asArray(config.css);
    for (const href of cssHrefs) {
      append("link", { rel: "stylesheet", href });
    }

    for (const script of config.script ?? []) append("script", script);

    const scripts = asArray(config.js);
    for (const src of scripts) append("script", { src });

    if (config.style) {
      const style = document.createElement("style");
      style.textContent = inlineContent("style", config.style);
      stageStyle(style);
      if (options.nonce !== undefined) style.setAttribute("nonce", options.nonce);
      style.dataset.yv = owner;
      document.head.append(style);
      nodes.push(style);
    }

    if (config.elements?.length) {
      renderedHead = await renderHeadElements(config.elements, owner, ownerIdSeed, options.nonce);
      if (cancelled) return;

      const template = document.createElement("template");
      template.innerHTML = renderedHead.ctx;
      const children = Array.from(template.content.children) as HTMLElement[];
      for (const child of children) {
        const stylesheet = child instanceof HTMLLinkElement && isStylesheet(child.rel);
        if (stylesheet) stageStylesheet(child);
        else if (child instanceof HTMLStyleElement) stageStyle(child);
        if (child instanceof HTMLTitleElement) {
          dynamicTitle = child;
          if (options.deferTitle) continue;
          claimTitle();
          installTitle(child);
          continue;
        }
        if (options.deferTitle && child instanceof HTMLScriptElement) { deferredScripts.push(child); authoredScripts.add(child); }
        else if (options.deferTitle && !stylesheet && !(child instanceof HTMLStyleElement)) deferredNodes.push(child);
        else document.head.append(child);
        nodes.push(child);
      }

    }

    await Promise.all(stylesheetWaits.map(wait => wait.ready));
    if (activated && renderedHead) await Wizard.RPS(renderedHead.oz, () => !cancelled && activated);
  })();

  const cleanup = (() => {
    if (cancelled) return;
    cancelled = true;
    try {
      cancelStylesheetWaits();
      styleObservers.forEach(({ observer, node, load }) => {
        observer?.disconnect();
        if (load) node.removeEventListener("load", load);
      });
      if (managedBinding) managedBinding.retire();
      else if (activated && renderedHead) Wizard.resetScope(ownerIdSeed);
    } finally {
      const managedTitle = dynamicTitle?.textContent ?? title;
      const shouldRestoreTitle = titleManaged && activeTitleOwner === titleOwner && document.title === managedTitle;
      const shouldRestoreLanguage = languageManaged && languageRoot && activeLanguageOwner === languageOwner &&
        languageRoot.getAttribute("lang") === (languageOwner.language ?? null);
      nodes.forEach((node) => {
        if (node.tagName === "BASE") releaseBaseNode(node as HTMLBaseElement, owner);
        else node.remove();
      });
      dynamicTitle?.remove();
      if (shouldRestoreTitle) {
        if (!titleOwner.previousTitleNode?.isConnected) document.title = titleOwner.previousTitle;
        activeTitleOwner = titleOwner.previousOwner;
      } else if (titleManaged && activeTitleOwner) {
        // If a newer head was activated before this owner was removed, splice
        // this owner's fallback into the title restoration chain.
        let descendant = activeTitleOwner;
        while (descendant.previousOwner) {
          if (descendant.previousOwner === titleOwner) {
            descendant.previousTitle = titleOwner.previousTitle;
            descendant.previousOwner = titleOwner.previousOwner;
            break;
          }
          descendant = descendant.previousOwner;
        }
      }
      if (shouldRestoreLanguage) {
        if (languageOwner.previousLanguage === null) languageRoot.removeAttribute("lang");
        else languageRoot.setAttribute("lang", languageOwner.previousLanguage);
        activeLanguageOwner = languageOwner.previousOwner;
      } else if (languageManaged && activeLanguageOwner === languageOwner) {
        activeLanguageOwner = languageOwner.previousOwner;
      } else if (languageManaged && activeLanguageOwner) {
        // Splice a disposed older owner from the active owner's restoration
        // chain even when the document language was externally changed. This
        // changes only ownership history; it never overwrites the external
        // attribute value.
        let descendant = activeLanguageOwner;
        while (descendant.previousOwner) {
          if (descendant.previousOwner === languageOwner) {
            descendant.previousLanguage = languageOwner.previousLanguage;
            descendant.previousOwner = languageOwner.previousOwner;
            break;
          }
          descendant = descendant.previousOwner;
        }
      }
    }
  }) as StagedHeadCleanup;
  cleanup.ready = (requiredStylesFailed ? Promise.race([requiredStylesFailed, ready]) : ready).catch(error => {
    if (error instanceof StylesheetLoadError && stylesheetWaitsCancelled) return;
    cleanup();
    throw error;
  });
  cleanup.install = () => {
    if (cancelled || activated) return;
    activated = true;
    if (Object.prototype.hasOwnProperty.call(options, "documentLanguage") && languageRoot) {
      languageOwner.previousLanguage = languageRoot.getAttribute("lang");
      languageOwner.previousOwner = activeLanguageOwner;
      languageManaged = true;
      activeLanguageOwner = languageOwner;
      if (options.documentLanguage === undefined) languageRoot.removeAttribute("lang");
      else languageRoot.setAttribute("lang", options.documentLanguage);
    }
    for (const [node, media] of stagedCssAttributes) {
      const style = node as HTMLStyleElement | HTMLLinkElement;
      const state = captureConnectedStyle(style);
      state.authoredMedia = media;
      connectedStyles.push(state);
      setConnectedStyle(state, true);
      state.mediaText = state.sheet?.media.mediaText ?? media ?? "";
      state.disabled = state.sheet?.disabled ?? state.authoredDisabled;
      if (style instanceof HTMLLinkElement) {
        const sync = () => {
          if (cancelled || !style.isConnected || !style.sheet) return;
          state.sheet = style.sheet;
          const mediaText = state.authoredMedia ?? "";
          if (stylesSuspended) {
            // The authored state remains the rollback target. A late load or
            // media mutation must not activate this sheet while its pair is parked.
            state.mediaText = mediaText;
            state.disabled = state.authoredDisabled;
            style.sheet.media.mediaText = "not all";
            style.sheet.disabled = true;
          } else {
            style.sheet.media.mediaText = mediaText;
            style.sheet.disabled = state.authoredDisabled;
            state.mediaText = style.sheet.media.mediaText;
            state.disabled = style.sheet.disabled;
          }
        };
        const observer = new MutationObserver(records => {
          if (records.some(record => record.attributeName === "media")) {
            state.authoredMedia = style.getAttribute("media");
            sync();
          }
        });
        observer.observe(style, { attributes: true, attributeFilter: ["media", "href"] });
        style.addEventListener("load", sync);
        styleObservers.push({ observer, node: style, load: sync });
      }
    }
    stagedCssAttributes.clear();
    if (dynamicTitle) {
      // A rendered title element is the single title source for this head.
      claimTitle(!options.deferTitle);
      installTitle(dynamicTitle);
    } else if (config.title !== undefined) {
      claimTitle(!options.deferTitle);
      const titleNode = document.createElement("title");
      titleNode.textContent = title;
      installTitle(titleNode);
    }
    for (const node of deferredNodes) {
      if (node.tagName === "BASE") document.head.insertBefore(node, document.head.querySelector("base"));
      else document.head.append(node);
    }
    deferredNodes.length = 0;
  };
  cleanup.capturePrevious = () => {
    if (cancelled || !options.deferTitle || titleManaged) return;
    titleOwner.previousTitle = document.title;
    titleOwner.previousTitleNode = previousTitleNode();
    titleOwner.previousOwner = activeTitleOwner;
  };
  cleanup.bind = async (isCurrent = () => true, gate) => {
    if (cancelled || !activated || !renderedHead || !isCurrent()) return;
    if (!gate) await Wizard.RPS(renderedHead.oz, () => !cancelled && activated && isCurrent());
    else {
      managedBinding = renderedHead.oz.bindRendererGeneration(document.head, undefined, false, undefined, gate);
      await managedBinding.ready;
      if (!cancelled && isCurrent()) managedBinding.resume();
    }
  };
  cleanup.finalize = () => {
    if (cancelled || !activated) return;
    for (const node of deferredScripts) document.head.append(node);
    deferredScripts.length = 0;
  };
  cleanup.suspend = () => {
    if (cancelled || suspendedNodes) return;
    managedBinding?.pause();
    stylesSuspended = true;
    connectedStyles.forEach(style => setConnectedStyle(style, false));
    suspendedNodes = nodes
      .filter(node => {
        if (authoredScripts.has(node) || !node.parentNode) return false;
        if (connectedStyles.some(style => style.node === node)) return false;
        if (node.tagName === "BASE") {
          // A base shared with a newer head belongs to that head too; parking it
          // would force the newer owner to re-insert it.
          const entry = baseOwnership.get(node as HTMLBaseElement);
          return !entry || !entry.hosts.some(host => host !== owner);
        }
        return true;
      })
      .map(node => ({ node, parent: node.parentNode!, next: node.nextSibling }));
    for (const entry of suspendedNodes) entry.node.remove();
  };
  cleanup.resume = () => {
    if (!suspendedNodes) return;
    for (const { node, parent, next } of suspendedNodes) {
      parent.insertBefore(node, next?.parentNode === parent ? next : null);
    }
    connectedStyles.forEach(restoreConnectedStyle);
    stylesSuspended = false;
    suspendedNodes = undefined;
    managedBinding?.resume();
  };
  cleanup.activate = async () => {
    cleanup.install();
    await cleanup.bind();
  };
  cleanup.cancel = cancelStylesheetWaits;
  return cleanup as StagedHeadCleanup;
}

export function removeHeadElements(owner: string) {
  if (typeof document === "undefined") return;
  document.head.querySelectorAll("[data-yv]").forEach((node) => {
    if (node.getAttribute("data-yv") !== owner) return;
    // Removing an external script does not undo its effects, and reinserting it
    // would execute it again. Leave loaded scripts in place, but release the
    // old head owner's marker so later cleanup cannot mistake it for a live
    // binding and a subsequent mount can establish its own ownership.
    if (node instanceof HTMLScriptElement && node.hasAttribute("src")) {
      node.removeAttribute("data-yv");
      return;
    }
    node.remove();
  });
}

