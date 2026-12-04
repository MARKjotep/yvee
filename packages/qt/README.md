# @yvee/qt

Typed browser DOM utilities for selecting elements, updating collections,
delegating events, and playing animations. Qt works with native DOM elements
and has zero runtime dependencies.

## Install

After the package is published:

```sh
npm install @yvee/qt
```

The package is ESM and includes TypeScript declarations. It is safe to import
during server rendering. Pass an explicit query root if the DOM comes from a
different document or a DOM implementation.

## Select and update elements

```ts
import { $, $all } from "@yvee/qt";

const input = $("input"); // Elem<HTMLInputElement> | undefined
if (input) input.value = "Search";

const list = document.querySelector("#results");
if (list) {
  $all("li", list).add("is-ready").attr("aria-busy", false);
}
```

- `$(selector, root?)` wraps the first match in an `Elem`. It returns
  `undefined` when there is no match or query root. You can also pass
  `{ id, class }` or an existing HTML or SVG element. Read the underlying
  node with `wrapped.e`. For selector-created wrappers, `wrapped.all`
  queries all matches again inside the original root.
- `$all(selector, root?)`, `$all(element)`, and `$all(iterable)` return an
  `ElementCollection`. The collection is an ordered snapshot of distinct raw
  elements. Iterate it, read `elements` or `length`, and use `first`,
  `at(index)`, or `wrap(index)` to access one result. Missing indexes return
  `undefined`. An empty collection is safe to chain.
- Query roots can be a `Document`, `Element`, or `DocumentFragment`, which
  includes `ShadowRoot`. CSS selectors use the browser's native selector API.
  Query each shadow root explicitly.
- Collection methods `filter` and `find` return new collections.
  `add`, `remove`, `attr`, and `text(value)` modify the matched
  nodes and return the same collection. `text()` returns the text of
  each node in collection order. Class removal changes the named classes.
  Use `node.remove()` to remove the element itself.

```ts
const host = document.querySelector("product-card");
const shadow = host?.shadowRoot;
if (shadow) {
  $all("button", shadow).filter("[data-action]").add("is-ready");
}
```

## Events and cleanup

Use `Elem.on()` for direct listeners or `delegate()` for controls that might
be rendered later. `delegate()` calls your handler with the native event and
the nearest matching node in the event's composed path before the given root.
The returned function removes the listener. You can also pass an
`AbortSignal`, `capture`, `passive`, or `once`. With `once`, the
first matching event removes the listener.

```ts
import { delegate } from "@yvee/qt";

const menu = document.querySelector("#menu");
const lifetime = new AbortController();
if (menu) {
  delegate(menu, "click", "button[data-action]", (event, button) => {
    event.preventDefault();
    button.setAttribute("aria-pressed", "true");
  }, { signal: lifetime.signal });
}
// When the view is disposed:
lifetime.abort();
```

## Animation presets

Import the functions you use from `@yvee/qt`. Each one returns fresh Web
Animations keyframes. Use `Elem.animate()` for chaining or native
`element.animate()` for a handle you can finish, pause, or cancel. The Qt
wrapper defaults to 300 ms, `ease`, and `fill: "forwards"`.

```js
import { $, fadeIn } from "@yvee/qt";

const panel = document.querySelector("#panel");
if (panel) $(panel).animate(fadeIn(), { duration: 180 });
```

### Reveal a dialog

```js
import { $, popIn } from "@yvee/qt";

function openDialog(dialog) {
  dialog.showModal();
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  $(dialog).animate(popIn(), { duration: 160, fill: "none" });
}
```

### Dismiss a toast after its exit animation

```js
import { $, fadeOut, slideIn } from "@yvee/qt";

function showToast(toast) {
  document.body.append(toast);
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const entrance = motion.matches ? undefined : toast.animate(slideIn("up", 12), {
    duration: 160,
    fill: "none",
  });

  toast.querySelector("[data-dismiss]")?.addEventListener("click", () => {
    entrance?.cancel();
    if (motion.matches) {
      toast.remove();
      return;
    }
    $(toast).animate(fadeOut(), { duration: 140 }, () => toast.remove());
  }, { once: true });
}
```

### Spin a loading indicator while a request runs

```js
import { spin } from "@yvee/qt";

async function loadResults(indicator) {
  indicator.hidden = false;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const animation = motion.matches ? undefined : indicator.animate(spin(), {
    duration: 800,
    easing: "linear",
    iterations: Infinity,
  });

  try {
    const response = await fetch("/api/results");
    if (!response.ok) throw new Error(`Request failed: ${response.status}`);
    return await response.json();
  } finally {
    animation?.cancel();
    indicator.hidden = true;
  }
}
```

### Draw attention to an invalid field

```js
import { $, shake } from "@yvee/qt";

function addInvalidFeedback(input) {
  input.addEventListener("invalid", () => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    $(input).animate(shake("X"), { duration: 240, fill: "none" });
  });
}
```

| Preset | Use |
| --- | --- |
| `fadeIn()`, `fadeOut()` | Reveal or dismiss content with opacity |
| `slideIn(direction?, distance?)`, `slideOut(direction?, distance?)` | Move in the given direction using a distance in CSS pixels |
| `popIn(fromScale?)`, `bounce(scale?)` | Add scale feedback to dialogs or buttons |
| `pulse(minOpacity?)`, `spin()` | Animate a loading placeholder or spinner |
| `shake(axis?)` | Draw attention along the X or Y axis |
| `color(values)`, `backgroundColor(values)` | Animate a theme change or transient highlight using a color or a sequence of colors |

The slide, scale, and rotation presets use individual CSS transform
properties. Existing `transform` styles can stay in place.
`@yvee/qt/animation` also exposes the named functions if you use keyframes
without the DOM wrapper. Migrate `anim.fade` to `fadeIn()` and
`anim.slide.left` to `slideIn("left")`.

## Content and attributes

- Use `insert(position).text(value)` for literal strings, or
  `insert(position).element(node)` for DOM nodes. `inner`, `append`,
  and `appendfirst` escape values by default.
- Use `insert(position).sanitizedHTML(source, sanitizer)` for untrusted
  rich text. Provide a synchronous sanitizer that returns a fresh
  `DocumentFragment`. Qt inserts the returned nodes directly into a supported
  HTML destination. `unsafeHTML()` and its deprecated alias `HTML()` accept
  trusted application-authored markup.
- Use `attr.set()` for attributes and `value` or `disabled` for live DOM
  properties. Known boolean attributes use presence semantics. Attribute
  setters reject inline event attributes and unsupported URL schemes.
- For custom content rendering, `setContentRenderer(renderer)` installs a
  renderer for the package instance and returns a cleanup function. It can
  return HTML and an optional `commit()` callback that runs after insertion.

## Build and verify

From the repository root:

```sh
npm --prefix packages/qt run build
bun test ./packages/qt/test/*.test.ts
bunx playwright test --config=packages/qt/playwright.config.ts
```

Run `npm pack` from `packages/qt` to build a local tarball. The package
contains ESM JavaScript and declarations for the root and animation entries.
