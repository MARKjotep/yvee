import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

export interface LiveServerOptions {
  entry?: string;
  basePath?: string;
  portEnv?: string;
  basePathEnv?: string;
  originEnv?: string;
  publicOriginEnv?: string;
  publicOrigin?: string;
  env?: Record<string, string> | ((context: { outputDir: string; origin: string }) => Record<string, string>);
  startupPath?: string;
  startupTimeoutMs?: number;
  requestTimeoutMs?: number;
  production?: boolean;
  readinessMarker?: boolean;
}

export interface LiveDemoOptions extends LiveServerOptions {}

export interface LiveDemo {
  origin: string;
  basePath: string;
  outputDir: string;
  url(path: string): string;
  close(): Promise<void>;
}

export interface LiveServerDependencies {
  makeOutputDir(): Promise<string>;
  reservePort(): Promise<number>;
  makeEnvironment(context: { outputDir: string; origin: string }): Record<string, string>;
  launch(command: string, args: string[], options: Parameters<typeof spawn>[2]): ChildProcess;
  checkReadiness(url: string, timeoutMs: number): Promise<boolean>;
  removeOutputDir(path: string): Promise<void>;
}

interface LiveServerTestTiming {
  terminationGraceMs: number;
  forcedTerminationTimeoutMs: number;
}

const liveServerDependencies: LiveServerDependencies = {
  makeOutputDir: () => mkdtemp(join(tmpdir(), "yvee-rossa-live-")),
  reservePort,
  makeEnvironment: () => ({ ...process.env as Record<string, string> }),
  launch: (command, args, options) => spawn(command, args, options),
  checkReadiness: async (url, timeoutMs) => {
    const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs), redirect: "manual" });
    const ready = response.status === 200;
    await response.body?.cancel();
    return ready;
  },
  removeOutputDir: (path) => rm(path, { recursive: true, force: true }),
};

/** A narrow seam for deterministic lifecycle tests; normal callers use startLiveServer. */
export function createLiveServerTestHarness(
  overrides: Partial<LiveServerDependencies>,
  timing: Partial<LiveServerTestTiming> = {},
) {
  const dependencies = { ...liveServerDependencies, ...overrides };
  const terminationTiming = {
    terminationGraceMs: timing.terminationGraceMs ?? 2_000,
    forcedTerminationTimeoutMs: timing.forcedTerminationTimeoutMs ?? 2_000,
  };
  return (options: LiveServerOptions = {}) => startLiveServerWithDependencies(options, dependencies, terminationTiming);
}

function normalizeBasePath(value: string): string {
  if (value === "/" || value === "") return "/";
  const segments = value.split("/").filter(Boolean);
  if (segments.some((part) => part === "." || part === "..")) {
    throw new Error(`Invalid demo base path: ${value}`);
  }
  return `/${segments.join("/")}`;
}

async function reservePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolveListen, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolveListen());
  });
  const address = server.address();
  if (!address || typeof address === "string") {
    await new Promise<void>((resolveClose) => server.close(() => resolveClose()));
    throw new Error("Could not allocate a loopback port for the live server.");
  }
  const { port } = address;
  await new Promise<void>((resolveClose, reject) =>
    server.close((error) => (error ? reject(error) : resolveClose())),
  );
  return port;
}

function waitForChildClose(closeEvent: Promise<void>, timeoutMs: number): Promise<boolean> {
  return new Promise((resolveClose) => {
    const timeout = setTimeout(() => resolveClose(false), timeoutMs);
    closeEvent.then(() => {
      clearTimeout(timeout);
      resolveClose(true);
    });
  });
}

function normalizeCleanupError(error: unknown, operation: string): Error {
  try {
    if (error instanceof Error) return error;
  } catch {
    // Treat exotic values with throwing prototype traps like other non-Error rejections.
  }
  let description = "an unprintable rejection value";
  try {
    description = String(error);
  } catch {
    // Keep the original value as `cause` without another custom conversion attempt.
  }
  return new Error(`${operation} failed: ${description}`, { cause: error });
}

async function terminate(
  child: ChildProcess | undefined,
  closeEvent: Promise<void> | undefined,
  timing: LiveServerTestTiming,
): Promise<void> {
  if (!child) return;
  if (!closeEvent) return;
  let signalError: Error | undefined;
  if (child.exitCode !== null || child.signalCode !== null) {
    if (!(await waitForChildClose(closeEvent, timing.forcedTerminationTimeoutMs))) {
      throw new Error(
        `Bun demo process exited but did not emit close within ${timing.forcedTerminationTimeoutMs}ms; cleanup could not confirm closure.`,
      );
    }
    return;
  }

  try {
    if (!child.kill("SIGTERM")) signalError = new Error("Could not deliver SIGTERM to the Bun demo process.");
  } catch (error) {
    signalError = normalizeCleanupError(error, "SIGTERM delivery");
  }
  if (await waitForChildClose(closeEvent, timing.terminationGraceMs)) {
    if (signalError) throw signalError;
    return;
  }

  try {
    if (!child.kill("SIGKILL")) {
      signalError ??= new Error("Could not deliver SIGKILL to the Bun demo process.");
    }
  } catch (error) {
    signalError ??= normalizeCleanupError(error, "SIGKILL delivery");
  }
  if (!(await waitForChildClose(closeEvent, timing.forcedTerminationTimeoutMs))) {
    throw signalError ?? new Error(
      `Bun demo process did not close within ${timing.forcedTerminationTimeoutMs}ms after SIGKILL; termination could not be confirmed.`,
    );
  }
  if (signalError) throw signalError;
}

/**
 * Start the real Bun demo against a per-instance temporary directory and an
 * OS-assigned loopback port. The returned close method is safe to call more
 * than once and removes client build and Playwright artifacts on every path.
 */
export async function startLiveServer(options: LiveServerOptions = {}): Promise<LiveDemo> {
  return startLiveServerWithDependencies(options, liveServerDependencies);
}

async function startLiveServerWithDependencies(
  options: LiveServerOptions,
  dependencies: LiveServerDependencies,
  terminationTiming: LiveServerTestTiming = { terminationGraceMs: 2_000, forcedTerminationTimeoutMs: 2_000 },
): Promise<LiveDemo> {
  const basePath = normalizeBasePath(options.basePath ?? "/");
  const outputDir = await dependencies.makeOutputDir();
  let child: ChildProcess | undefined;
  let childClose: Promise<void> | undefined;
  let closePromise: Promise<void> | undefined;
  let output = "";
  const append = (chunk: Buffer | string) => {
    output = `${output}${chunk.toString()}`.slice(-16_000);
  };
  let childError: Error | undefined;
  let origin = "";
  let effectiveOrigin = "";
  const url = (path: string) => {
    if (!effectiveOrigin) throw new Error("Live server origin is not available before readiness.");
    return `${effectiveOrigin}${basePath === "/" ? "" : basePath}${path.startsWith("/") ? path : `/${path}`}`;
  };
  const requestTimeoutMs = options.requestTimeoutMs ?? 2_000;
  const startupTimeoutMs = options.startupTimeoutMs ?? 45_000;
  const close = (): Promise<void> => {
    if (!closePromise) {
      closePromise = (async () => {
        let terminationFailed = false;
        let terminationError: unknown;
        let removalFailed = false;
        let removalError: unknown;
        try {
          await terminate(child, childClose, terminationTiming);
        } catch (error) {
          terminationFailed = true;
          terminationError = error;
        }
        try {
          await dependencies.removeOutputDir(outputDir);
        } catch (error) {
          removalFailed = true;
          removalError = error;
        }
        const normalizedTermination = terminationFailed
          ? normalizeCleanupError(terminationError, "Bun demo process termination")
          : undefined;
        const normalizedRemoval = removalFailed
          ? normalizeCleanupError(removalError, "Live server output removal")
          : undefined;
        if (terminationFailed && removalFailed) {
          throw new AggregateError(
            [normalizedTermination, normalizedRemoval],
            "Live server cleanup failed during process termination and output directory removal.",
            { cause: normalizedTermination },
          );
        }
        if (terminationFailed) throw normalizedTermination;
        if (removalFailed) throw normalizedRemoval;
      })();
    }
    return closePromise;
  };

  try {
    const port = await dependencies.reservePort();
    origin = `http://127.0.0.1:${port}`;
    effectiveOrigin = origin;
    const portEnv = options.portEnv ?? "YVEE_BUN_PORT";
    const basePathEnv = options.basePathEnv ?? "YVEE_BUN_BASE_PATH";
    const originEnv = options.originEnv;
    const extraEnv = typeof options.env === "function"
      ? options.env({ outputDir, origin })
      : options.env;
    const publicOriginEnv = options.publicOriginEnv ?? "YVEE_PUBLIC_ORIGIN";
    const childEnv: Record<string, string> = {
      ...dependencies.makeEnvironment({ outputDir, origin }),
      ...extraEnv,
      TMPDIR: outputDir,
      [portEnv]: String(port),
      [basePathEnv]: basePath,
      YVEE_PLAYWRIGHT_OUTPUT_DIR: join(outputDir, "playwright"),
    };
    if (options.production !== undefined) childEnv.YVEE_BUN_PRODUCTION = options.production ? "1" : "0";
    if (options.readinessMarker) childEnv.YVEE_TEST_READY = "1";
    if (originEnv) childEnv[originEnv] = origin;
    if (publicOriginEnv && (options.publicOrigin || origin)) {
      childEnv[publicOriginEnv] = options.publicOrigin ?? origin;
    }
    const bun = process.env.BUN_EXECUTABLE ?? "bun";
    child = dependencies.launch(bun, ["run", resolve(repoRoot, options.entry ?? "examples/yvee-bun/server.ts")], {
      cwd: repoRoot,
      env: childEnv,
      stdio: ["ignore", "pipe", "pipe"],
    });
    childClose = new Promise<void>((resolveClose) => child!.once("close", () => resolveClose()));
    child.on("error", (error) => { childError = error; });
    child.stdout?.on("data", append);
    child.stderr?.on("data", append);

    const deadline = Date.now() + startupTimeoutMs;
    while (Date.now() < deadline) {
      if (childError) throw childError;
      const ready = output.match(/YVEE_READY\s+(https?:\/\/[^\s]+)/);
      if (options.readinessMarker && ready?.[1]) {
        const readyUrl = new URL(ready[1]);
        if (readyUrl.hostname !== "127.0.0.1" && readyUrl.hostname !== "localhost") {
          throw new Error(`Bun demo reported a non-loopback listener: ${readyUrl.origin}`);
        }
        if (readyUrl.origin !== origin) {
          throw new Error(`Bun demo readiness origin ${readyUrl.origin} does not match allocated origin ${origin}.`);
        }
        effectiveOrigin = readyUrl.origin;
      }
      if (child.exitCode !== null || child.signalCode !== null) {
        throw new Error(`Bun demo exited before readiness (code ${child.exitCode}, signal ${child.signalCode}).`);
      }
      try {
        if (!effectiveOrigin) {
          await new Promise((resolveWait) => setTimeout(resolveWait, 125));
          continue;
        }
        if (await dependencies.checkReadiness(url(options.startupPath ?? "/"), requestTimeoutMs)) {
          return { origin: effectiveOrigin, basePath, outputDir, url, close };
        }
      } catch {
        // The socket may not be listening yet. Keep polling until the bound.
      }
      if (childError) throw childError;
      await new Promise((resolveWait) => setTimeout(resolveWait, 125));
    }
    throw new Error(`Live server did not become ready within ${startupTimeoutMs}ms.`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    let cleanupFailed = false;
    let cleanupError: unknown;
    try {
      await close();
    } catch (failure) {
      cleanupFailed = true;
      cleanupError = failure;
    }
    const startupFailure = new Error(`${message}\nBun demo output:\n${output || "(no output captured)"}`, { cause: error });
    if (cleanupFailed) {
      Object.assign(startupFailure, {
        cleanupError: normalizeCleanupError(cleanupError, "Live server startup cleanup"),
      });
    }
    throw startupFailure;
  }
}

export async function startLiveDemo(options: LiveDemoOptions = {}): Promise<LiveDemo> {
  return startLiveServer({
    entry: "examples/yvee-bun/server.ts",
    portEnv: "YVEE_BUN_PORT",
    basePathEnv: "YVEE_BUN_BASE_PATH",
    publicOriginEnv: "YVEE_PUBLIC_ORIGIN",
    readinessMarker: true,
    startupPath: "/tasks",
    ...options,
  });
}

export async function fetchWithTimeout(
  input: string | URL,
  init: RequestInit = {},
  timeoutMs = 5_000,
): Promise<Response> {
  const signal = init.signal
    ? AbortSignal.any([init.signal, AbortSignal.timeout(timeoutMs)])
    : AbortSignal.timeout(timeoutMs);
  return fetch(input, { ...init, signal });
}
