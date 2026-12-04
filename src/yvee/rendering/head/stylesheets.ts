export function waitForStylesheets(links: HTMLLinkElement[]) {
  const pending = new Set<() => void>();
  const ready = Promise.all(links.map((link) => new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      pending.delete(finish);
      window.clearTimeout(timeout);
      link.removeEventListener("load", finish);
      link.removeEventListener("error", finish);
      resolve();
    };

    const timeout = window.setTimeout(finish, 8000);
    pending.add(finish);
    link.addEventListener("load", finish, { once: true });
    link.addEventListener("error", finish, { once: true });
  }))).then(() => undefined);

  return {
    ready,
    cancel() {
      for (const finish of [...pending]) finish();
    },
  };
}

/** A stylesheet's effective state while its owning head is temporarily parked. */
export type ConnectedStyleState = {
  node: HTMLStyleElement | HTMLLinkElement;
  sheet: CSSStyleSheet | null;
  mediaText: string;
  disabled: boolean;
  authoredMedia: string | null;
  authoredDisabled: boolean;
};

export function captureConnectedStyle(node: HTMLStyleElement | HTMLLinkElement): ConnectedStyleState {
  const sheet = node.sheet;
  return {
    node,
    sheet,
    mediaText: sheet?.media.mediaText ?? node.getAttribute("media") ?? "",
    disabled: sheet?.disabled ?? node.hasAttribute("disabled"),
    authoredMedia: node.getAttribute("media"),
    authoredDisabled: sheet?.disabled ?? node.hasAttribute("disabled"),
  };
}

/** Switch a connected stylesheet through CSSOM, preserving the native sheet. */
export function setConnectedStyle(state: ConnectedStyleState, active: boolean) {
  const { node } = state;
  const sheet = node.isConnected ? node.sheet : null;
  if (sheet) {
    // A linked href can replace its sheet before the load listener refreshes
    // the owner journal. Switch the sheet currently attached to the node.
    state.sheet = sheet;
    sheet.media.mediaText = active ? (state.authoredMedia ?? "") : "not all";
    sheet.disabled = active ? state.authoredDisabled : true;
    return;
  }
  // A missing sheet cannot contribute CSS yet. Leave its authored
  // attributes alone; a later load is parked through the captured owner.
  if (!active) return;
  // Error/deadline fallback: no parsed sheet exists to switch through CSSOM.
  if (active) {
    if (state.authoredMedia === null) node.removeAttribute("media");
    else node.setAttribute("media", state.authoredMedia);
    node.toggleAttribute("disabled", state.authoredDisabled);
  } else {
    node.setAttribute("media", "not all");
    node.setAttribute("disabled", "");
  }
}

export function restoreConnectedStyle(state: ConnectedStyleState) {
  const sheet = state.node.isConnected ? state.node.sheet : null;
  if (sheet) {
    state.sheet = sheet;
    sheet.media.mediaText = state.mediaText;
    sheet.disabled = state.disabled;
    return;
  }
  if (state.authoredMedia === null) state.node.removeAttribute("media");
  else state.node.setAttribute("media", state.authoredMedia);
  state.node.toggleAttribute("disabled", state.disabled);
}
