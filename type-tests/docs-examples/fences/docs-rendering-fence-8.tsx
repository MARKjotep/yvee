// @docs-example source=docs/rendering.md fence=8 part=main
import { Page } from "yvee";
class SamplePage extends Page {
// @docs-example-body-start
override body() {
  const seeded = this.ssrData<{ user: string }>();
  return <p>{seeded ? `Hello ${seeded.user}` : "Local view"}</p>;
}
// @docs-example-body-end

}

export {};
