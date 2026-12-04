// @docs-example source=docs/guard-design.md fence=1 part=main
// @docs-example-body-start
import { requireGuard, type GuardContext } from "yvee";

const canEdit = requireGuard<GuardContext<unknown, unknown, {
  permissions: readonly string[];
}>>(
  ({ data }) => data.permissions.includes("project:edit"),
  { kind: "redirect", to: "/forbidden", replace: true },
);
// @docs-example-body-end

export {};
