// @docs-example source=docs/rendering.md fence=4 part=main
// @docs-example-body-start
const panel = document.querySelector("#details");
panel?.classList.add("is-open");
panel?.setAttribute("aria-expanded", "true");
// @docs-example-body-end

export {};
