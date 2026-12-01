export type Fence = {
  source: string;
  ordinal: number;
  line: number;
  language: string;
  body: string;
};

export type ModuleMapping = {
  source: string;
  ordinal: number;
  part: string;
  path: string;
  body: string;
};

export type FenceScan = {
  fences: Fence[];
  unsupported: Array<{ source: string; line: number; language: string }>;
  failures: string[];
};

const supportedLanguages = new Set([
  "ts",
  "tsx",
  "typescript",
  "jsx",
  "typescriptreact",
  "typescript-jsx",
]);

export function scanFences(source: string, markdown: string): FenceScan {
  const fences: Fence[] = [];
  const unsupported: FenceScan["unsupported"] = [];
  const failures: string[] = [];
  const lines = markdown.split(/\r?\n/);
  let supportedOrdinal = 0;
  for (let index = 0; index < lines.length; index++) {
    const opening = lines[index]?.match(/^\s*(`{3,}|~{3,})(.*)$/);
    if (!opening) continue;

    const delimiter = opening[1] ?? "";
    const info = (opening[2] ?? "").trim();
    const language = (info.split(/\s+/, 1)[0] ?? "").toLowerCase();
    const openingLine = index + 1;
    const bodyLines: string[] = [];
    index++;
    let closed = false;
    while (index < lines.length) {
      const closingMark = lines[index]?.match(/^\s*(`+|~+)\s*$/)?.[1];
      if (
        closingMark &&
        closingMark[0] === delimiter[0] &&
        closingMark.length >= delimiter.length
      ) {
        closed = true;
        break;
      }
      bodyLines.push(lines[index] ?? "");
      index++;
    }
    if (!closed) {
      failures.push(`${source}:${openingLine}: unclosed fenced block`);
      return { fences, unsupported, failures };
    }

    if (supportedLanguages.has(language)) {
      supportedOrdinal++;
      fences.push({
        source,
        ordinal: supportedOrdinal,
        line: openingLine,
        language,
        body: bodyLines.join("\n"),
      });
    } else if (language && /^(?:ts|tsx|typescript)/.test(language)) {
      failures.push(
        `${source}:${openingLine}: unsupported TypeScript-like fence label ${language}`,
      );
    } else {
      unsupported.push({ source, line: openingLine, language });
    }
  }
  return { fences, unsupported, failures };
}

export function splitFenceModules(fence: Fence): {
  parts: Map<string, string>;
  failures: string[];
} {
  const lines = fence.body.split("\n");
  const page = lines.indexOf("// page.tsx");
  const view = lines.indexOf("// status-view.tsx");
  if (page < 0 && view < 0) {
    return { parts: new Map([["main", fence.body]]), failures: [] };
  }
  if (
    page < 0 ||
    view <= page ||
    lines.lastIndexOf("// page.tsx") !== page ||
    lines.lastIndexOf("// status-view.tsx") !== view
  ) {
    return {
      parts: new Map(),
      failures: [`${fence.source}:${fence.line}: unsupported two-module marker structure`],
    };
  }
  if (lines.slice(0, page).some((line) => line.trim() !== "")) {
    return {
      parts: new Map(),
      failures: [
        `${fence.source}:${fence.line}: unexpected content before the first split-module marker`,
      ],
    };
  }
  const trimBlankEdges = (segment: string[]) => {
    while (segment.length && segment[0] === "") segment.shift();
    while (segment.length && segment.at(-1) === "") segment.pop();
    return segment.join("\n");
  };
  return {
    parts: new Map([
      ["page.tsx", trimBlankEdges(lines.slice(page + 1, view))],
      ["status-view.tsx", trimBlankEdges(lines.slice(view + 1))],
    ]),
    failures: [],
  };
}

export function validateMappings(
  fences: Fence[],
  mappings: ModuleMapping[],
): string[] {
  const failures: string[] = [];
  const sourceId = (source: string, ordinal: number) => `${source}#${ordinal}`;
  const fencesById = new Map(fences.map((fence) => [sourceId(fence.source, fence.ordinal), fence]));
  const mappedById = new Map<string, ModuleMapping[]>();
  for (const mapping of mappings) {
    const id = sourceId(mapping.source, mapping.ordinal);
    if (!fencesById.has(id)) failures.push(`${mapping.path}: points to missing source fence ${id}`);
    const existing = mappedById.get(id) ?? [];
    if (existing.some((item) => item.part === mapping.part)) {
      failures.push(`${mapping.path}: duplicate mapping for ${id} part=${mapping.part}`);
    }
    existing.push(mapping);
    mappedById.set(id, existing);
  }

  for (const fence of fences) {
    const id = sourceId(fence.source, fence.ordinal);
    const split = splitFenceModules(fence);
    failures.push(...split.failures);
    const expectedParts = split.parts;
    const actualParts = mappedById.get(id) ?? [];
    if (actualParts.length !== expectedParts.size) {
      failures.push(
        `${fence.source}:${fence.line}: expected ${expectedParts.size} fixture module(s) for ${id}, found ${actualParts.length}`,
      );
    }
    for (const [part, expectedBody] of expectedParts) {
      const actual = actualParts.find((item) => item.part === part);
      if (!actual) {
        failures.push(`${fence.source}:${fence.line}: missing fixture module part=${part}`);
      } else if (actual.body !== expectedBody) {
        failures.push(`${actual.path}: source body differs from ${fence.source}:${fence.line} part=${part}`);
      }
    }
    for (const actual of actualParts) {
      if (!expectedParts.has(actual.part)) {
        failures.push(`${actual.path}: unexpected module part=${actual.part} for ${id}`);
      }
    }
  }
  return failures;
}

export function missingRequiredSupportFiles(
  paths: string[],
  required: string[],
): string[] {
  return required
    .filter((path) => !paths.includes(path))
    .map((path) => `Missing required support fixture: ${path}`);
}
