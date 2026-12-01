// @docs-example source=docs/routing.md fence=6 part=main
// @docs-example-body-start
import type { Guard } from "yvee";

const accountGuard: Guard = ({ data }) =>
  data.signedIn === true
    ? { kind: "allow" }
    : { kind: "redirect", to: "/login", returnTo: true };
// @docs-example-body-end

export {};
