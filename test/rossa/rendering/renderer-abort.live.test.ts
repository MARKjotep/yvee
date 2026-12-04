import { describe, expect, it } from "bun:test";
import { startRendererAbortServer } from "./renderer-abort.live.server";
import type { FixtureState } from "./renderer-fixtures";

const enabled = process.env.YVEE_ROSSA_LIVE === "1";
const timeoutMs = 3_000;

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => { resolve = done; });
  return { promise, resolve };
}

function bounded<T>(promise: Promise<T>, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${label} after ${timeoutMs}ms.`)), timeoutMs);
    promise.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (error) => { clearTimeout(timer); reject(error); },
    );
  });
}

async function until(check: () => boolean, label: string) {
  const deadline = Date.now() + timeoutMs;
  while (!check()) {
    if (Date.now() >= deadline) throw new Error(`Timed out waiting for ${label}.`);
    await Bun.sleep(10);
  }
}

async function cancellationLifecycle(base: "/" | "/journal", mode: "rossa" | "bun-control") {
  const state: FixtureState = { disposed: [], fetches: [], hostAborts: [], rendererAborts: [] };
  const started = deferred();
  const release = deferred();
  state.hold = { started: started.resolve, wait: release.promise };
  const server = await startRendererAbortServer(base, state, mode);
  const controller = new AbortController();
  let pendingOutcome: "response" | "rejected" | undefined;
  const pending = fetch(server.url("aborted", `${mode}-cancelled`), { signal: controller.signal })
    .then(async (response) => { pendingOutcome = "response"; await response.arrayBuffer(); })
    .catch(() => { pendingOutcome = "rejected"; });

  try {
    await bounded(started.promise, `server-side render start at ${base}`);

    const concurrent = await bounded(
      fetch(server.url("ok", `${mode}-concurrent`), { signal: AbortSignal.timeout(timeoutMs) }),
      "concurrent HTTP response",
    );
    expect(concurrent.status, "independent concurrent HTTP request").toBe(200);
    expect(await bounded(concurrent.text(), "concurrent response body")).toContain(`${mode}-concurrent:Live`);

    controller.abort(new Error("client disconnected"));
    await until(() => (state.hostAborts?.includes(`${mode}-cancelled`) ?? false), "host request.signal abort");
    await until(() => (state.rendererAborts?.includes(`${mode}-cancelled`) ?? false), "renderer signal abort");
    // The gated page fetch is still held here. Release occurs only after both layers observed cancellation.
    expect(state.hostAborts?.filter((id) => id === `${mode}-cancelled`)).toHaveLength(1);
    expect(state.rendererAborts?.filter((id) => id === `${mode}-cancelled`)).toHaveLength(1);
    await until(
      () => state.disposed.includes(`${mode}-cancelled`),
      "cancelled renderer request disposal before gate release",
    );
    expect(state.disposed.filter((id) => id === `${mode}-cancelled`), "cancelled request disposer before release")
      .toHaveLength(1);

    release.resolve();
    await bounded(pending, "cancelled client fetch settlement");
    expect(pendingOutcome, "aborted client fetch").toBe("rejected");
    expect(state.disposed.filter((id) => id === `${mode}-cancelled`), "cancelled request disposer").toHaveLength(1);
    expect(state.disposed.filter((id) => id === `${mode}-concurrent`), "concurrent request disposer").toHaveLength(1);

    delete state.hold;
    const followUp = await bounded(
      fetch(server.url("ok", `${mode}-follow-up`), { signal: AbortSignal.timeout(timeoutMs) }),
      "follow-up HTTP response",
    );
    expect(followUp.status, "follow-up HTTP request").toBe(200);
    expect(await bounded(followUp.text(), "follow-up response body")).toContain(`${mode}-follow-up:Live`);
    expect(state.disposed.filter((id) => id === `${mode}-follow-up`), "follow-up request disposer").toHaveLength(1);
  } finally {
    // Never leave a page fetch blocked if a bounded assertion fails.
    release.resolve();
    controller.abort(new Error("test teardown"));
    delete state.hold;
    try {
      await bounded(pending, "pending client fetch during teardown");
    } finally {
      await bounded(server.close(), "loopback server shutdown");
    }
  }
}

for (const base of ["/", "/journal"] as const) {
  describe.skipIf(!enabled)(`live renderer cancellation at ${base}`, () => {
    it("confirms Bun's request signal and renderer cancellation with the same client lifecycle", async () => {
      await cancellationLifecycle(base, "bun-control");
    });

    it("observes a real HTTP client disconnect at the host and renderer, then serves follow-up work", async () => {
      await cancellationLifecycle(base, "rossa");
    });
  });
}
