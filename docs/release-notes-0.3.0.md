# Yvee 0.3.0

**Status: prepared locally. Not published.**

## Keep the previous styled view

Router and Region transitions now keep the previous styled view by default
if a required linked stylesheet fails or exceeds the eight-second deadline.
If you rely on opening the destination even without those styles, preserve
the 0.2.x behavior explicitly:

```ts
app.head({ stylesheetFailure: "continue" });
```

Existing `"retain"` configuration is still valid. Page and Region settings
can override the app policy. Direct document loads are unchanged. Optional
stylesheets do not block navigation in retain mode.

## Preserve Back and Forward entries when styles fail

In retain mode, a failed history traversal returns to the displayed entry
when it can be identified, without replacing the intended destination.
A subsequent Back or Forward retry can reach that original entry after CSS
recovers. If the browser or app cannot identify the entry safely, Yvee does
not guess or replace an unowned history slot.

The `app.onError(error, url)` callback reports
`YVEE_STYLESHEET_UNAVAILABLE` with reason `"error"` or `"deadline"`.
Applications can use it to offer a visible retry. See the
[CSS recovery guide](assets.md#keep-the-previous-view-if-essential-css-is-unavailable).

## Packed route size

Compared with the 0.2.8 reference, the packed first-route fixture grew by
1,142–1,151 bytes gzip or 1,079–1,102 bytes Brotli across split and mirrored
builds at `/` and `/portal`. No JavaScript requests were added. The accepted
0.3.0 measurements are the new reference; the future-growth tolerance and
request limits are unchanged.

Publishing is a separate step under the
[manual release procedure](release-process-0.2.0.md#manual-publication).
