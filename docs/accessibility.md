# Browser interaction and accessibility evidence

The renderer emits native HTML attributes and delegates editing, constraint
validation, submit events, focus, keyboard activation, and form reset to the
browser. Known HTML boolean attributes use presence semantics: a boolean `true`
adds the attribute, and boolean `false` removes it. String values such as
`"false"` still add a known boolean attribute, as required by HTML. Boolean
values for other attributes serialize as the literal `"true"` or `"false"`,
including `data-*`, `aria-*`, and enumerated attributes such as
`contenteditable`, `draggable`, and `spellcheck`.

Static `undefined` values are omitted. Nullish dynamic non-boolean values set an
empty attribute value; use `$.attr.del` to remove an attribute explicitly.
Renderer attributes and `$.attr.set` remain attribute-oriented. The explicit
`Elem.value` and `Elem.disabled` setters update live DOM properties. This
boundary means an attribute update can affect the browser's reflected default
while preserving a dirty live input value. Attribute conversion and form
reflection are covered by `test/dom/native-attributes.test.tsx` and
`browser/native-attributes.spec.ts`.

### Input values and application state

For text-like controls, a plain JSX `value` or a state-bound `value` updates the
HTML `value` attribute, which sets the control's default value. The browser owns
the live value while the control is dirty after user editing: later attribute
updates do not force the live value back to a stale state value. This is
Yvee's native, uncontrolled behavior; it is not a controlled-input binding.

If application logic needs the current value in its model, read it from an
`input` or `change` handler, or read successful controls from `FormData` when
submitting. If code intentionally needs to replace the live value, get a DOM
reference and assign its `.value` property (or use `Elem.value`). That explicit
write changes the live property; JSX and reactive attribute updates do not
continuously synchronize it. The browser continues to manage editing,
composition, autofill, and caret behavior.

The automated composition coverage dispatches synthetic browser events. It
does not exercise a physical keyboard with a platform IME or a real browser
autofill profile, so those behaviors are not claimed as device-tested.

The native form-controls browser fixture also runs axe-core against its form
before exercising keyboard submission, required-field validation, successful
controls, and reset behavior. This verifies only that fixture; it is not an
accessibility audit of consumer forms.

## Semantic HTML and author responsibilities

Use elements for their built-in meaning and behavior: links for navigation,
buttons for actions, headings for page structure, and native form controls for
input. Give controls accessible names with visible text or an associated
`<label>`; use ARIA naming or relationship attributes when native HTML does not
express the needed name or relationship. ARIA supplements semantics and does
not add missing keyboard behavior or repair an incorrect element choice.

Yvee renders the elements and attributes you provide and leaves native
keyboard activation and browser behavior to the browser. It does not choose
semantics, infer labels, or automatically remediate accessibility issues. The
automated route fixture checks named links and a button, a labeled navigation
landmark, axe-core violations, keyboard tab movement and Enter activation, and
route heading focus plus a polite status announcement. These checks cover
that fixture in the configured Playwright projects; they do not establish
framework-wide accessibility or assistive-technology support.

## Keyboard focus and skip links

Keep a visible focus indicator for keyboard users. Avoid global rules that
remove browser outlines, such as `outline: none` or `outline: 0`; if a custom
focus style replaces the browser indicator, make the replacement easy to see
against its background. The repository-authored `docs/`, `src/`, and `browser/`
sources were searched for those outline-suppression declarations and none were
found. This source search does not cover consumer application styles.

A conventional skip link points to the main content, whose `tabindex="-1"`
allows it to receive programmatic focus when reached by the link:

```html
<a href="#main-content">Skip to main content</a>
<main id="main-content" tabindex="-1">
  ...
</main>
```

When the document has a `<base href="/">`, a fragment-only URL such as
`#main-content` resolves against `/`, not the current route. Use an explicit
same-route URL such as `/current-route#main-content` in that case.

If the link is visually hidden until focused, ensure its focus style makes it
visible. Check the destination and focus behavior in the application and
browsers you support; this example is author guidance, not a claim that Yvee
creates or verifies skip links.

`browser/accessibility.spec.ts` checks keyboard Tab movement through its
controls and page-heading focus after route navigation.
`browser/route-accessibility.spec.ts` checks focus restoration around
back/forward navigation and that a same-page fragment does not imply
route-heading focus. `browser/keyed.spec.ts` checks that a focused input retains
its focus and text selection when its row moves, including a forced
`insertBefore` fallback. These are fixture-specific results from the configured
Playwright browser projects, not a guarantee for every DOM update or
application.

## Dialogs, overlays, and touch targets

Use native `<dialog>` with `showModal()` for a modal dialog. The browser makes
the rest of the document inert while it is modal, provides Escape dismissal by
default, and manages focus within the dialog. Give it an accessible name, offer
an obvious close control, and return focus to the control that opened it. A
`method="dialog"` form closes the dialog when its button is activated:

```html
<button id="open-help" type="button">Open help</button>
<dialog id="help" aria-labelledby="help-title">
  <h2 id="help-title">Help</h2>
  <p>Instructions for this task.</p>
  <form method="dialog">
    <button type="submit">Close help</button>
  </form>
</dialog>
<script>
  const opener = document.querySelector('#open-help');
  const dialog = document.querySelector('#help');

  opener.addEventListener('click', () => dialog.showModal());
  dialog.addEventListener('close', () => opener.focus());
</script>
```

Do not cancel the dialog's `cancel` event if Escape should close it. If the
opener can disappear while the dialog is open, choose a sensible fallback
focus target before restoring focus. Test open, close-button, Escape, and
focus-return behavior with keyboard and assistive technology in supported
browsers.

A non-modal overlay or popover has different focus behavior: it does not make
the background inert or contain focus. Keep it in a logical reading and tab
order, provide a clear dismissal action, and do not move focus into it unless
the interaction calls for that move. When it closes, avoid forcing focus back
if the user has deliberately moved elsewhere. Use native popover behavior when
it fits the interaction, and verify keyboard and screen-reader behavior for
the target browsers.

Keep keyboard focus visible. If an interface adds movement or transitions,
disable or shorten nonessential motion for users who request reduced motion;
for example, only enable a transform transition when motion is allowed:

```css
.panel {
  transition: none;
}

@media (prefers-reduced-motion: no-preference) {
  .panel {
    transition: transform 160ms ease;
  }
}
```

Yvee's route scrolling also respects `prefers-reduced-motion`; see
[SPA route focus and announcements](routing.md#spa-route-focus-and-announcements).
That behavior does not control transitions in application components.

Make interactive touch targets comfortably sized and leave enough space between
nearby controls to reduce accidental activation. A 44 by 44 CSS pixel target is
a useful design goal where it fits the interface. WCAG 2.2's AA minimum target
size criterion is 24 by 24 CSS pixels, subject to its exceptions and spacing
rules; its enhanced 44 by 44 criterion is AAA. See the W3C guidance for
[Target Size (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)
and [Target Size (Enhanced)](https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced.html).
Use padding to enlarge the clickable area without changing the visible icon,
and test at the zoom and viewport sizes your application supports.

Yvee supplies DOM elements and attributes, not a dialog or overlay system.
Optional component libraries are responsible for the accessibility behavior
of their own components and for testing their keyboard, focus, naming, and
reduced-motion behavior across the browsers and assistive technologies they
support.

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
