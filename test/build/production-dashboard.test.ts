import { expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

it("renders the authenticated dashboard from a minified production server bundle", async () => {
  const scratch = await mkdtemp(join(tmpdir(), "yvee-production-dashboard-"));

  try {
    const outputDir = join(scratch, "bundle");
    const build = await Bun.build({
      entrypoints: [join(process.cwd(), "examples/yvee-bun/create-app.tsx")],
      outdir: outputDir,
      target: "bun",
      format: "esm",
      splitting: true,
      minify: true,
    });

    expect(build.success).toBe(true);
    expect(build.outputs.length).toBeGreaterThan(1);

    const entry = build.outputs.find((output) =>
      output.path.endsWith("create-app.js"),
    ) ?? build.outputs[0];
    if (!entry) throw new Error("Production dashboard bundle has no entry");

    const productionApp = await import(pathToFileURL(entry.path).href);
    const app = productionApp.createDemoApp();
    app.use(({ data }) =>
      data["user"] ? undefined : { kind: "stop" },
    );

    const renderer = app.render();
    const anonymous = await renderer.withStatus({ url: "/dashboard" });
    expect(anonymous.status).toBe(403);
    expect(anonymous.reason).toBe("guard-stop");
    expect(anonymous.html).not.toContain("Operations at a glance.");

    const authenticated = await renderer.withStatus({
      url: "/dashboard",
      data: { user: { id: "ada", name: "Ada" } },
    });
    expect(authenticated.status).toBe(200);
    expect(authenticated.html).toContain("Yvee Workspace");
    expect(authenticated.html).toContain("Operations at a glance.");
    expect(authenticated.html).toContain("Getting started");
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
});
