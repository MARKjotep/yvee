import { describe, expect, it } from "bun:test";
import {
  missingRequiredSupportFiles,
  scanFences,
  splitFenceModules,
  validateMappings,
  type Fence,
  type ModuleMapping,
} from "../../scripts/doc-example-sync";

const fence = (body: string): Fence => ({
  source: "docs/sample.md",
  ordinal: 1,
  line: 1,
  language: "ts",
  body,
});

const mapping = (part: string, body: string, path = `fences/${part}.ts`): ModuleMapping => ({
  source: "docs/sample.md",
  ordinal: 1,
  part,
  path,
  body,
});

describe("documentation example synchronization", () => {
  it("recognizes backtick and tilde fences with matching delimiter characters and lengths", () => {
    const scan = scanFences(
      "docs/sample.md",
      "````TS\nconst first = 1;\n~~~\n````\n~~~tsx\nconst second = 2;\n~~~~\n",
    );
    expect(scan.failures).toEqual([]);
    expect(scan.fences.map(({ language, body }) => [language, body])).toEqual([
      ["ts", "const first = 1;\n~~~"],
      ["tsx", "const second = 2;"],
    ]);
  });

  it("normalizes supported language labels without changing the body", () => {
    const scan = scanFences("README.md", "```TypeScript-JSX\nexport {};\n```\n");
    expect(scan.failures).toEqual([]);
    expect(scan.fences).toHaveLength(1);
    expect(scan.fences[0]?.language).toBe("typescript-jsx");
  });

  it("rejects TypeScript-like unsupported labels and unclosed fences", () => {
    const unsupported = scanFences("docs/sample.md", "```typescript-extra\nlet x = 1;\n```\n");
    expect(unsupported.failures.join("\n")).toContain("unsupported TypeScript-like fence label");

    const unclosed = scanFences("docs/sample.md", "~~~tsx\nlet x = 1;\n");
    expect(unclosed.failures.join("\n")).toContain("unclosed fenced block");
  });

  it("rejects nonblank text before split-module markers", () => {
    const result = splitFenceModules(
      fence("injected();\n// page.tsx\nexport {};\n// status-view.tsx\nexport {};"),
    );
    expect(result.failures.join("\n")).toContain("unexpected content before the first split-module marker");
  });

  it("rejects changed and missing source bodies", () => {
    const source = fence("export const value = 1;");
    expect(validateMappings([source], [mapping("main", "export const value = 2;")]).join("\n"))
      .toContain("source body differs");
    expect(validateMappings([source], []).join("\n")).toContain("missing fixture module part=main");
  });

  it("rejects duplicate and extra module mappings", () => {
    const source = fence("export const value = 1;");
    const duplicate = validateMappings(
      [source],
      [mapping("main", source.body, "fences/one.ts"), mapping("main", source.body, "fences/two.ts")],
    );
    expect(duplicate.join("\n")).toContain("duplicate mapping");

    const extra = validateMappings([source], [mapping("main", source.body), mapping("extra", "", "fences/extra.ts")]);
    expect(extra.join("\n")).toContain("unexpected module part=extra");
  });

  it("rejects mappings to a missing source fence and missing required support fixtures", () => {
    const missingSource = validateMappings([], [mapping("main", "", "fences/orphan.ts")]);
    expect(missingSource.join("\n")).toContain("points to missing source fence");
    expect(missingRequiredSupportFiles(["fences/app.ts"], ["native-forms.tsx"]))
      .toEqual(["Missing required support fixture: native-forms.tsx"]);
  });

  it("accepts a valid split-module fixture mapping", () => {
    const source = fence("\n// page.tsx\nexport const page = 1;\n// status-view.tsx\nexport const status = 2;\n");
    expect(validateMappings(
      [source],
      [mapping("page.tsx", "export const page = 1;"), mapping("status-view.tsx", "export const status = 2;")],
    )).toEqual([]);
  });
});
