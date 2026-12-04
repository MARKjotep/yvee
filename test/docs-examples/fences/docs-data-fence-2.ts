// @docs-example source=docs/data.md fence=2 part=main
// @docs-example-body-start
import { local } from "yvee";

const isSession = (value: unknown): value is { token: string } =>
  typeof value === "object" &&
  value !== null &&
  "token" in value &&
  typeof value.token === "string";

const session = local.get("session", isSession).value; // { token: string } | undefined
// @docs-example-body-end

export {};
