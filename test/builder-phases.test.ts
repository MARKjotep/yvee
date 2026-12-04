import { describe, expect, it } from "bun:test";
import { BuilderPhaseError, builderPhases, runBuilderPhases, type BuilderPhase } from "../builder-phases";

describe("Yvee package builder phases", () => {
  for (const failedPhase of builderPhases) {
    it(`reports ${failedPhase} failures and stops later phases`, async () => {
      const completed: BuilderPhase[] = [];
      const steps = Object.fromEntries(builderPhases.map(phase => [phase, async () => {
        if (phase === failedPhase) throw new Error("fixture failure");
        completed.push(phase);
      }])) as Record<BuilderPhase, () => Promise<void>>;

      await expect(runBuilderPhases(steps)).rejects.toMatchObject({
        name: "BuilderPhaseError",
        phase: failedPhase,
        message: `${failedPhase} failed: fixture failure`,
      } satisfies Partial<BuilderPhaseError>);
      expect(completed).toEqual(builderPhases.slice(0, builderPhases.indexOf(failedPhase)));
    });
  }

  it("runs all phases in dependency order when each succeeds", async () => {
    const completed: BuilderPhase[] = [];
    const steps = Object.fromEntries(builderPhases.map(phase => [phase, async () => { completed.push(phase); }])) as
      Record<BuilderPhase, () => Promise<void>>;
    await runBuilderPhases(steps);
    expect(completed).toEqual(builderPhases);
  });
});
