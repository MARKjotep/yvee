export const builderPhases = [
  "Runtime build",
  "Declaration emission",
  "Declaration bundling",
  "Asset declaration copy",
  "Runtime graph validation and cleanup",
] as const;

export type BuilderPhase = typeof builderPhases[number];
export type BuilderPhaseSteps = Record<BuilderPhase, () => Promise<unknown>>;

export class BuilderPhaseError extends Error {
  readonly phase: BuilderPhase;

  constructor(phase: BuilderPhase, cause: unknown) {
    super(`${phase} failed: ${cause instanceof Error ? cause.message : String(cause)}`, { cause });
    this.name = "BuilderPhaseError";
    this.phase = phase;
  }
}

/** Run package build phases in order and attach the failing phase to errors. */
export async function runBuilderPhases(steps: BuilderPhaseSteps): Promise<void> {
  for (const phase of builderPhases) {
    try {
      await steps[phase]();
    } catch (error) {
      throw new BuilderPhaseError(phase, error);
    }
  }
}
