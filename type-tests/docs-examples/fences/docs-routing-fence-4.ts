// @docs-example source=docs/routing.md fence=4 part=main
// @docs-example-body-start
type GuardResult =
  | void
  | { kind: "allow" }
  | { kind: "stop" }
  | { kind: "redirect"; to: string; replace?: boolean; returnTo?: boolean | string };
// @docs-example-body-end

export {};
