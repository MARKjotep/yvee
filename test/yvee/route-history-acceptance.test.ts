import { expect, it } from "bun:test";
import { RouteHistory } from "../../src/yvee/client/runtime/history";
import type { YveeURL } from "../../src/yvee/routing/path";
import { Stateful } from "../../src/core/state/stateful.core";
import { YveeClient } from "../../src/yvee/client/runtime/client";

const target: YveeURL = { path: "/next", search: "?x=1", hash: "#part", params: new URLSearchParams("x=1") };

it("confirms the expected marker and address and rejects cancelled and thrown writes", () => {
  const names = ["window", "location", "history"] as const;
  const originals = names.map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const);
  let href = "https://example.test/old";
  let entry: unknown = { old: true };
  let mode: "accept" | "cancel" | "throw" = "accept";
  const location = { get protocol() { return new URL(href).protocol; }, get href() { return href; } };
  const write = (state: unknown, _unused: string, address?: string | URL | null) => {
    if (mode === "throw") throw new Error("write failed");
    if (mode === "cancel") return;
    entry = state;
    href = new URL(String(address), href).href;
  };
  Object.assign(globalThis, { window: { scrollX: 0, scrollY: 0, location }, location, history: { get state() { return entry; }, pushState: write, replaceState: write } });
  try {
    const history = new RouteHistory({ id: "test", enabled: true, currentURL: () => undefined });
    const accept = history.prepareAcceptance(target);
    mode = "cancel";
    expect(accept).toThrow("not accepted");
    expect(href).toBe("https://example.test/old");
    expect(entry).toEqual({ old: true });
    expect(accept).toThrow("single use");
    mode = "throw";
    expect(history.prepareAcceptance(target)).toThrow("write failed");
    mode = "accept";
    history.prepareAcceptance(target, { value: 3 }, true)();
    expect(href).toBe("https://example.test/next?x=1#part");
    expect(entry).toMatchObject({ path: "/next?x=1#part", value: 3, yveeScrollEntry: expect.any(String) });
  } finally {
    for (const [name, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else Reflect.deleteProperty(globalThis, name);
    }
  }
});

it("evaluates the user head provider before starting managed publication", async () => {
  const previous: YveeURL = { path: "/old", search: "", hash: "", params: new URLSearchParams() };
  const body = new Stateful<unknown[]>(["old"]);
  let staged = false;
  let calls = 0;
  const client = new YveeClient({
    id: "head-preparation", base: "/", useHistory: false, root: body,
    url: new Stateful(target), onLoading() {}, onError() {},
    getHead() { calls++; throw new Error("user head failed"); },
    async load() { return { kind: "ready", body: ["new"], head: {}, url: target, status: 200 }; },
  } as never);
  const internal = client as unknown as {
    mounted: boolean; currentURL: YveeURL; view: { invalidate(): void; discardPending(): void; stage(): never };
    runTransition(url: YveeURL): Promise<void>;
  };
  internal.mounted = true;
  internal.currentURL = previous;
  internal.view = { invalidate() {}, discardPending() {}, stage() { staged = true; throw new Error("unexpected stage"); } };
  await expect(internal.runTransition(target)).rejects.toThrow("user head failed");
  expect(calls).toBe(1);
  expect(staged).toBe(false);
  expect(internal.currentURL).toBe(previous);
  expect(body.value).toEqual(["old"]);
});
