# Yvee 0.2.8

**Status: prepared for release. Not published.**

## Router scroll and history

A full-page client transition updates the viewport with the new body and its
styles instead of first showing it at the previous route's position. Back and
Forward restore the saved entry position, cross-route fragments use their
anchor when available, and a failed transition restores the outgoing view's
scroll. A short, guarded correction allows late-rendered content to reach a
saved offset without fighting new user scroll input. Same-page fragment and
Region-container scroll keep their existing paths.

## Optional required stylesheet retention

To keep the current styled view if an incoming required stylesheet fails or
exceeds the eight-second deadline, set `stylesheetFailure: "retain"` in the
app, page, or Region head. A later navigation can retry; late results from a
canceled transition cannot activate the old request. Initial rendering and
the default `"continue"` failure behavior are unchanged. See [CSS ownership
and recovery](assets.md#keep-the-previous-view-if-essential-css-is-unavailable)
for optional links, failure reasons, and `onError`.

Verified on Chromium, Firefox, and WebKit, including actual linked and rebuilt
Onsei routes, and split and mirrored Yvee builds. In the pinned package
fixture, cold JavaScript grew by 988–1,018 bytes with gzip and 922–975 bytes
with Brotli versus the previous 0.2.6 reference. Request counts did not change.
The 0.2.8 measurements are the new reference; the future-growth tolerance
and request limits are unchanged. Publication remains separate under the
[manual release procedure](release-process-0.2.0.md#manual-publication).
