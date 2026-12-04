import { decodeHash, type YveeURL } from "../../routing/path";

/** Owns the live region; the coordinator supplies transition ownership checks. */
export class RouteAccessibility {
  private status: HTMLDivElement | undefined;
  constructor(private readonly id: string, private readonly element: () => HTMLElement | undefined) {}

  dispose() { this.status?.remove(); this.status = undefined; }

  mount() {
    const status = document.createElement("div");
    status.dataset.yveeRouteStatus = this.id;
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    status.setAttribute("aria-atomic", "true");
    Object.assign(status.style, {
      position: "absolute",
      width: "1px",
      height: "1px",
      padding: "0",
      margin: "-1px",
      overflow: "hidden",
      clip: "rect(0, 0, 0, 0)",
      whiteSpace: "nowrap",
      border: "0",
    });
    document.body.append(status);
    this.status = status;
  }

  /** Focus only an explicitly focusable in-app fragment target, without moving scroll. */
  focusFragment(url: YveeURL, isCurrent: () => boolean) {
    if (!isCurrent() || !url.hash) return;
    const element = this.element();
    if (!element) return;
    const hash = decodeHash(url.hash);
    if (hash === undefined) return;
    const target = document.getElementById(hash);
    if (
      !target ||
      !(element === target || element.contains(target)) ||
      !target.hasAttribute("tabindex")
    ) return;
    target.focus({ preventScroll: true });
  }

  commit(url: YveeURL, isCurrent: () => boolean) {
    const element = this.element();
    if (!isCurrent() || !element) return;
    const hash = url.hash ? decodeHash(url.hash) : undefined;
    const hashTarget = hash === undefined ? null : document.getElementById(hash);
    const target = hashTarget && (element === hashTarget || element.contains(hashTarget))
      ? hashTarget
      : (element.matches("[data-yvee-focus]") ? element : null)
        ?? element.querySelector<HTMLElement>("[data-yvee-focus]")
        ?? (element.matches("h1") ? element : null)
        ?? element.querySelector<HTMLElement>("h1")
        ?? (element.tagName === "BODY" ? null : element);

    if (target) {
      const addedTabIndex = !target.hasAttribute("tabindex");
      if (addedTabIndex) target.setAttribute("tabindex", "-1");
      target.focus({ preventScroll: true });
      if (addedTabIndex) {
        if (document.activeElement === target) {
          target.addEventListener("blur", () => {
            if (target.getAttribute("tabindex") === "-1") target.removeAttribute("tabindex");
          }, { once: true });
        } else if (target.getAttribute("tabindex") === "-1") {
          target.removeAttribute("tabindex");
        }
      }
    }

    const status = this.status;
    if (!status) return;
    status.textContent = "";
    requestAnimationFrame(() => {
      if (isCurrent() && status.isConnected) {
        status.textContent = document.title || target?.textContent?.trim() || url.path;
      }
    });
  }
}
