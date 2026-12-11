import { underBase } from "../client-config";
import { Page, route, type PageLeaveContext } from "yvee";

export class HomeRoute extends Page {
  private exitAnimation?: Animation;

  override async pageWillLeave({ signal }: PageLeaveContext) {
    const card = document.querySelector<HTMLElement>(".home-card");
    if (!card || signal.aborted || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    this.exitAnimation?.cancel();
    const animation = card.animate(
      [{ opacity: 1, transform: "translateY(0)" }, { opacity: 0, transform: "translateY(-8px)" }],
      { duration: 240, easing: "cubic-bezier(0.4, 0, 1, 1)", fill: "forwards" },
    );
    this.exitAnimation = animation;
    const cancel = () => animation.cancel();
    signal.addEventListener("abort", cancel, { once: true });
    const restore = this.resources.timeout(cancel, 1500);
    try {
      await animation.finished;
    } catch (error) {
      if (!signal.aborted) throw error;
    } finally {
      signal.removeEventListener("abort", cancel);
      if (signal.aborted) restore();
    }
  }

  override head() {
    return (
      <>
        <title>Home · Yvee Bun example</title>
        <meta name="description" content="Yvee server rendering and client navigation with Bun." />
        <link rel="stylesheet" href={underBase("/styles/home.css")} />
      </>
    );
  }

  override body() {
    return import("../views/home");
  }
}

route("/")(HomeRoute);
