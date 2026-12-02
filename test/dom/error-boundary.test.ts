import { describe, expect, it } from "bun:test";
import { Stateful } from "../../src/core/state/stateful.core";
import { dom, renderDom } from "../../src/dom/dom.dom";
import { ErrorBoundary } from "../../src/yvee/rendering/error-boundary";

const render = (node: Awaited<ReturnType<typeof ErrorBoundary>>) => renderDom(node, "boundary-test");

describe("experimental ErrorBoundary", () => {
  it("shows the fallback for rejected child construction", async () => {
    const node = await ErrorBoundary({
      render: () => Promise.reject(new Error("offline")),
      fallback: error => dom("p", {}, `Failed: ${(error as Error).message}`),
    });

    expect((await render(node)).ctx).toBe('<div data-yv-error-boundary id="boundary-test-0"><p>Failed: offline</p></div>');
  });

  it("lets a nested boundary handle its own child failure", async () => {
    const nested = ErrorBoundary({
      render: () => Promise.reject(new Error("inner")),
      fallback: error => dom("b", {}, `Inner ${(error as Error).message}`),
    });
    const outer = await ErrorBoundary({
      render: () => dom("section", {}, nested),
      fallback: () => dom("i", {}, "outer"),
    });

    expect((await render(outer)).ctx).toBe('<div data-yv-error-boundary id="boundary-test-0"><section><div data-yv-error-boundary id="boundary-test-0-1"><b>Inner inner</b></div></section></div>');
  });

  it("retries and replaces fallback after recovery", async () => {
    let shouldFail = true;
    let retry!: () => Promise<void>;
    const node = await ErrorBoundary({
      render: () => shouldFail ? Promise.reject(new Error("first")) : dom("p", {}, "recovered"),
      fallback: (error, reset) => {
        retry = reset;
        return dom("p", {}, `Failed: ${(error as Error).message}`);
      },
    });

    shouldFail = false;
    await retry();
    expect((await render(node)).ctx).toBe('<div data-yv-error-boundary id="boundary-test-0"><p>recovered</p></div>');
  });

  it("refreshes fallback after a failed retry", async () => {
    let retry!: () => Promise<void>;
    let count = 0;
    const node = await ErrorBoundary({
      render: () => Promise.reject(new Error(`failure-${++count}`)),
      fallback: (error, reset) => {
        retry = reset;
        return dom("p", {}, String((error as Error).message));
      },
    });

    await retry();
    expect((await render(node)).ctx).toBe('<div data-yv-error-boundary id="boundary-test-0"><p>failure-2</p></div>');
  });

  it("ignores an older retry that settles after the newest retry", async () => {
    let retry!: () => Promise<void>;
    const pending: ((value: Awaited<ReturnType<typeof dom>>) => void)[] = [];
    let calls = 0;
    const node = await ErrorBoundary({
      render: () => {
        if (calls++ === 0) return Promise.reject(new Error("initial"));
        return new Promise(resolve => pending.push(resolve));
      },
      fallback: (_error, reset) => {
        retry = reset;
        return dom("p", {}, "fallback");
      },
    });

    const older = retry();
    const newer = retry();
    pending[1]!(await dom("p", {}, "newest"));
    await newer;
    pending[0]!(await dom("p", {}, "older"));
    await older;

    expect((await render(node)).ctx).toBe('<div data-yv-error-boundary id="boundary-test-0"><p>newest</p></div>');
  });

  it("reserves its wrapper marker", async () => {
    for (const name of ["data-yv-error-boundary", "DATA-YV-ERROR-BOUNDARY"]) {
      await expect(ErrorBoundary({
        [name]: "custom",
        render: () => dom("p"),
        fallback: () => null,
      })).rejects.toThrow("reserved");
    }
  });

  it("catches promise rejection inside a returned DOM context", async () => {
    const node = await ErrorBoundary({
      render: () => dom("section", {}, Promise.reject(new Error("nested"))),
      fallback: error => dom("p", {}, (error as Error).message),
    });

    expect((await render(node)).ctx).toBe('<div data-yv-error-boundary id="boundary-test-0"><p>nested</p></div>');
  });
});
