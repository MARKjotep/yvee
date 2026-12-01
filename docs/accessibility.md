# Browser interaction and accessibility evidence

The renderer emits native HTML attributes and delegates editing, constraint
validation, submit events, focus, keyboard activation, and form reset to the
browser. Stateful boolean attributes are toggled as DOM attributes; ordinary
values use their string form. An omitted `undefined` value does not render an
attribute. Static false boolean attributes are omitted, while ordinary false
values serialize as `"false"`. Removing a dynamic value is currently expressed
by assigning `false` for a boolean attribute; nullish non-boolean values follow
the renderer's current string conversion. These details are covered by
`test/dom/native-attributes.test.tsx` and should be treated as current renderer
behavior rather than a separate form abstraction.

## Automated browser targets

Playwright config currently runs Chromium, Firefox, and WebKit projects against
its pinned local toolchain. The browser specs cover successful-control
`FormData`, required-field validation, dirty text/checkbox/select/textarea reset,
file values, composition event delivery, focus and keyboard link activation,
SVG/`foreignObject` parsing, route focus and live announcements, and denied
local-storage access. `browser/environment.spec.ts` asserts that the running
engine exposes a concrete version; the run report must capture that version
separately before making a version-specific support claim. Playwright WebKit is a
WebKit test target; it does not establish support for installed Safari, iOS,
Android, or an embedded WebView.

## Manual target checks

No physical Safari, iOS, Android, or WebView target is available in this
workspace. Before making claims for one of those platforms, run the following
checks on the exact OS, browser and version, and retain the result with that
version:

1. Type and edit a form while using the platform IME, including candidate
selection and composition cancellation; confirm the final value and caret.
2. Submit valid and invalid forms with keyboard and assistive technology;
   confirm native validation, control labels and announced route changes.
3. Tab through links and controls, activate links with the keyboard, and confirm
   route focus moves to the current page heading without stealing focus from a
   newer route.
4. Select a file, reset dirty controls, and inspect `FormData` for successful
   controls and the selected file.
5. Open SVG content with an HTML control under `foreignObject` and confirm the
   expected native namespace and interaction.

The automated composition test dispatches composition/input events in the
browser. It does not emulate a real platform IME. Accessibility automation uses
axe-core plus keyboard and route-announcement assertions; it is not a substitute
for the manual assistive-technology checks above.
