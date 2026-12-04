import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { access, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "bun:test";
import {
  createLiveServerTestHarness,
  type LiveServerDependencies,
} from "./live-server";
import type { ChildProcess } from "node:child_process";

const directories: string[] = [];
afterEach(async () => {
  await Promise.all(directories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

async function outputDir(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), "yvee-live-server-test-"));
  directories.push(directory);
  return directory;
}

async function expectRemoved(directory: string) {
  await expect(access(directory)).rejects.toMatchObject({ code: "ENOENT" });
}

class FakeChild extends EventEmitter {
  stdout = new PassThrough();
  stderr = new PassThrough();
  exitCode: number | null = null;
  signalCode: NodeJS.Signals | null = null;
  killCalls: string[] = [];

  kill(signal = "SIGTERM") {
    this.killCalls.push(signal);
    queueMicrotask(() => {
      this.signalCode = signal as NodeJS.Signals;
      this.emit("close", null, signal);
    });
    return true;
  }
}

function fakeChildLaunch(child = new FakeChild()) {
  return { child, launch: (() => child as unknown as ChildProcess) as LiveServerDependencies["launch"] };
}

describe("live server startup cleanup", () => {
  test("removes the directory when port reservation fails and preserves the failure", async () => {
    let directory = "";
    const start = createLiveServerTestHarness({
      makeOutputDir: async () => (directory = await outputDir()),
      reservePort: async () => { throw new Error("simulated bind denial"); },
    });

    await expect(start()).rejects.toMatchObject({
      message: expect.stringContaining("simulated bind denial"),
      cause: expect.objectContaining({ message: "simulated bind denial" }),
    });
    await expectRemoved(directory);
  });

  test("preserves the startup failure and exposes a failed directory removal", async () => {
    const startupFailure = new Error("simulated reservation failure");
    const cleanupFailure = new Error("simulated output removal failure");
    let directory = "";
    let removeAttempts = 0;
    const start = createLiveServerTestHarness({
      makeOutputDir: async () => (directory = await outputDir()),
      reservePort: async () => { throw startupFailure; },
      removeOutputDir: async () => {
        removeAttempts += 1;
        throw cleanupFailure;
      },
    });

    let caught: (Error & { cleanupError?: unknown }) | undefined;
    try {
      await start();
    } catch (error) {
      caught = error as Error & { cleanupError?: unknown };
    }

    expect(caught).toBeInstanceOf(Error);
    expect(caught?.message).toContain(startupFailure.message);
    expect(caught?.cause).toBe(startupFailure);
    expect(caught?.cleanupError).toBe(cleanupFailure);
    expect(removeAttempts).toBe(1);
    await expect(access(directory)).resolves.toBeNull();
  });

  test("preserves a startup cleanup rejection with an undefined reason", async () => {
    const startupFailure = new Error("simulated reservation failure");
    let directory = "";
    const start = createLiveServerTestHarness({
      makeOutputDir: async () => (directory = await outputDir()),
      reservePort: async () => { throw startupFailure; },
      removeOutputDir: async () => { throw undefined; },
    });

    let caught: (Error & { cleanupError?: unknown }) | undefined;
    try {
      await start();
    } catch (error) {
      caught = error as Error & { cleanupError?: unknown };
    }

    expect(caught).toBeInstanceOf(Error);
    expect(caught?.cause).toBe(startupFailure);
    expect(caught?.cleanupError).toBeInstanceOf(Error);
    expect((caught?.cleanupError as Error).message).toContain("undefined");
    expect(Object.hasOwn(caught?.cleanupError as object, "cause")).toBe(true);
    expect((caught?.cleanupError as Error & { cause?: unknown }).cause).toBeUndefined();
    await expect(access(directory)).resolves.toBeNull();
  });

  test("removes the directory when the environment factory fails", async () => {
    let directory = "";
    const start = createLiveServerTestHarness({
      makeOutputDir: async () => (directory = await outputDir()),
      reservePort: async () => 32123,
    });

    await expect(start({ env: () => { throw new Error("simulated environment failure"); } }))
      .rejects.toMatchObject({
        message: expect.stringContaining("simulated environment failure"),
        cause: expect.objectContaining({ message: "simulated environment failure" }),
      });
    await expectRemoved(directory);
  });

  test("removes the directory when child launch throws", async () => {
    let directory = "";
    const start = createLiveServerTestHarness({
      makeOutputDir: async () => (directory = await outputDir()),
      reservePort: async () => 32123,
      launch: (() => { throw new Error("simulated launch failure"); }) as LiveServerDependencies["launch"],
    });

    await expect(start()).rejects.toMatchObject({
      message: expect.stringContaining("simulated launch failure"),
      cause: expect.objectContaining({ message: "simulated launch failure" }),
    });
    await expectRemoved(directory);
  });

  test("observes a child error after launch, terminates it, and keeps that error visible", async () => {
    const { child, launch } = fakeChildLaunch();
    let directory = "";
    const start = createLiveServerTestHarness({
      makeOutputDir: async () => (directory = await outputDir()),
      reservePort: async () => 32123,
      launch: ((...args) => {
        const child = launch(...args);
        queueMicrotask(() => (child as unknown as FakeChild).emit("error", new Error("simulated child spawn error")));
        return child;
      }) as LiveServerDependencies["launch"],
    });

    await expect(start({ startupTimeoutMs: 100 })).rejects.toMatchObject({
      message: expect.stringContaining("simulated child spawn error"),
      cause: expect.objectContaining({ message: "simulated child spawn error" }),
    });
    expect(child.killCalls).toContain("SIGTERM");
    await expectRemoved(directory);
  });

  test("terminates a launched child and removes the directory after readiness times out", async () => {
    const { child, launch } = fakeChildLaunch();
    let directory = "";
    const start = createLiveServerTestHarness({
      makeOutputDir: async () => (directory = await outputDir()),
      reservePort: async () => 32124,
      launch,
    });

    await expect(start({ startupTimeoutMs: 20, requestTimeoutMs: 10 }))
      .rejects.toMatchObject({
        message: expect.stringContaining("Live server did not become ready"),
        cause: expect.objectContaining({ message: expect.stringContaining("Live server did not become ready") }),
      });
    expect(child.killCalls).toContain("SIGTERM");
    await expectRemoved(directory);
  });

  test("shares close across concurrent and repeated calls", async () => {
    const { child, launch } = fakeChildLaunch();
    let directory = "";
    const start = createLiveServerTestHarness({
      makeOutputDir: async () => (directory = await outputDir()),
      reservePort: async () => 32125,
      launch,
      checkReadiness: async () => true,
    });
    const demo = await start();

    const firstClose = demo.close();
    const concurrentClose = demo.close();
    expect(concurrentClose).toBe(firstClose);
    await Promise.all([firstClose, concurrentClose, demo.close()]);
    await demo.close();
    expect(child.killCalls).toEqual(["SIGTERM"]);
    await expectRemoved(directory);
  });

  test("removes the output directory even when child termination reports an error", async () => {
    const child = new FakeChild();
    child.kill = ((signal = "SIGTERM") => {
      child.killCalls.push(signal);
      child.exitCode = 0;
      child.emit("close", 0, null);
      throw new Error("simulated termination failure");
    }) as typeof child.kill;
    const { launch } = fakeChildLaunch(child);
    let directory = "";
    const start = createLiveServerTestHarness({
      makeOutputDir: async () => (directory = await outputDir()),
      reservePort: async () => 32126,
      launch,
      checkReadiness: async () => true,
    });
    const demo = await start();

    await expect(demo.close()).rejects.toThrow("simulated termination failure");
    await expectRemoved(directory);
  });

  test("preserves termination and output removal failures from close", async () => {
    const terminationFailure = new Error("simulated termination failure");
    const removalFailure = new Error("simulated output removal failure");
    const child = new FakeChild();
    child.kill = ((signal = "SIGTERM") => {
      child.killCalls.push(signal);
      child.exitCode = 0;
      child.emit("close", 0, null);
      throw terminationFailure;
    }) as typeof child.kill;
    const { launch } = fakeChildLaunch(child);
    let directory = "";
    let removeAttempts = 0;
    const start = createLiveServerTestHarness({
      makeOutputDir: async () => (directory = await outputDir()),
      reservePort: async () => 32128,
      launch,
      checkReadiness: async () => true,
      removeOutputDir: async () => {
        removeAttempts += 1;
        throw removalFailure;
      },
    });
    const demo = await start();

    let caught: AggregateError | undefined;
    try {
      await demo.close();
    } catch (error) {
      caught = error as AggregateError;
    }

    expect(caught).toBeInstanceOf(AggregateError);
    expect(caught?.errors).toEqual([terminationFailure, removalFailure]);
    expect(caught?.cause).toBe(terminationFailure);
    expect(removeAttempts).toBe(1);
    expect(child.killCalls).toEqual(["SIGTERM"]);
    await expect(access(directory)).resolves.toBeNull();
  });

  test("aggregates termination and output removal rejections with undefined reasons", async () => {
    const child = new FakeChild();
    child.kill = ((signal = "SIGTERM") => {
      child.killCalls.push(signal);
      throw undefined;
    }) as typeof child.kill;
    const { launch } = fakeChildLaunch(child);
    let directory = "";
    let removeAttempts = 0;
    const start = createLiveServerTestHarness({
      makeOutputDir: async () => (directory = await outputDir()),
      reservePort: async () => 32129,
      launch,
      checkReadiness: async () => true,
      removeOutputDir: async () => {
        removeAttempts += 1;
        throw undefined;
      },
    }, { terminationGraceMs: 5, forcedTerminationTimeoutMs: 5 });
    const demo = await start();

    let caught: AggregateError | undefined;
    try {
      await demo.close();
    } catch (error) {
      caught = error as AggregateError;
    }

    expect(caught).toBeInstanceOf(AggregateError);
    expect(caught?.errors).toHaveLength(2);
    for (const error of caught?.errors ?? []) {
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).toContain("undefined");
      expect(Object.hasOwn(error as object, "cause")).toBe(true);
      expect((error as Error & { cause?: unknown }).cause).toBeUndefined();
    }
    expect(removeAttempts).toBe(1);
    expect(child.killCalls).toEqual(["SIGTERM", "SIGKILL"]);
    await expect(access(directory)).resolves.toBeNull();
  });

  test("aggregates cleanup failure when a rejection value cannot be stringified", async () => {
    const terminationFailure = new Error("simulated termination failure");
    const hostileRemovalFailure = {
      toString() {
        throw new Error("custom string conversion failed");
      },
    };
    const child = new FakeChild();
    child.kill = ((signal = "SIGTERM") => {
      child.killCalls.push(signal);
      child.exitCode = 0;
      child.emit("close", 0, null);
      throw terminationFailure;
    }) as typeof child.kill;
    const { launch } = fakeChildLaunch(child);
    let directory = "";
    let removeAttempts = 0;
    const start = createLiveServerTestHarness({
      makeOutputDir: async () => (directory = await outputDir()),
      reservePort: async () => 32130,
      launch,
      checkReadiness: async () => true,
      removeOutputDir: async () => {
        removeAttempts += 1;
        throw hostileRemovalFailure;
      },
    });
    const demo = await start();

    let caught: AggregateError | undefined;
    try {
      await demo.close();
    } catch (error) {
      caught = error as AggregateError;
    }

    expect(caught).toBeInstanceOf(AggregateError);
    expect(caught?.errors).toHaveLength(2);
    expect(caught?.errors[0]).toBe(terminationFailure);
    expect(caught?.errors[1]).toBeInstanceOf(Error);
    expect((caught?.errors[1] as Error).message).toContain("unprintable rejection value");
    expect((caught?.errors[1] as Error & { cause?: unknown }).cause).toBe(hostileRemovalFailure);
    expect(child.killCalls).toEqual(["SIGTERM"]);
    expect(removeAttempts).toBe(1);
  });

  test("bounds cleanup when both signals are refused and the child never closes", async () => {
    const child = new FakeChild();
    child.kill = ((signal = "SIGTERM") => {
      child.killCalls.push(signal);
      return false;
    }) as typeof child.kill;
    const { launch } = fakeChildLaunch(child);
    let directory = "";
    let removeAttempts = 0;
    const start = createLiveServerTestHarness({
      makeOutputDir: async () => (directory = await outputDir()),
      reservePort: async () => 32127,
      launch,
      checkReadiness: async () => true,
      removeOutputDir: async (path) => {
        removeAttempts += 1;
        await rm(path, { recursive: true, force: true });
      },
    }, { terminationGraceMs: 10, forcedTerminationTimeoutMs: 10 });
    const demo = await start();
    const startedAt = Date.now();

    const close = demo.close();
    expect(demo.close()).toBe(close);
    await expect(close).rejects.toThrow("Could not deliver SIGTERM");

    expect(Date.now() - startedAt).toBeLessThan(500);
    expect(child.killCalls).toEqual(["SIGTERM", "SIGKILL"]);
    expect(removeAttempts).toBe(1);
    await expectRemoved(directory);
    await expect(demo.close()).rejects.toThrow("Could not deliver SIGTERM");
    expect(removeAttempts).toBe(1);
  });
});
