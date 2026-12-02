// @docs-example source=docs/routing.md fence=11 part=main
// @docs-example-body-start
import type { Guard } from "yvee";

const clientOnly: Guard = ({ server }) =>
  server ? { kind: "stop" } : { kind: "allow" };
// @docs-example-body-end

export {};
