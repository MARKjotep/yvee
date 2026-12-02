// @docs-example source=docs/routing.md fence=9 part=main
import { Yvee } from "yvee";
const app = new Yvee({ id: "docs-example" });
// @docs-example-body-start
import { allGuards, paramsGuard, requireGuard } from "yvee";

const validId = paramsGuard({ id: (value) => /^\d+$/.test(value) });
const featureEnabled = requireGuard(
  ({ data }) => data.featureEnabled === true,
  { kind: "redirect", to: "/" },
);

app.use(allGuards(featureEnabled, validId));
// @docs-example-body-end

export {};
