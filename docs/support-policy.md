# Support policy

**Status:** Approved policy. This records tested targets and current
compatibility boundaries; it does not guarantee compatibility with untested
environments or establish a long-term maintenance commitment.

## What is currently checked

The repository's CI configuration targets GitHub Actions `ubuntu-latest`,
Node.js `24.22.1`, and Bun `1.4.5`. It installs the lockfile dependencies and
runs unit tests, source and consumer TypeScript checks, the asset build check,
package build and packed-consumer checks, then Playwright's Chromium, Firefox,
and WebKit projects. Hosted run [46588628545](https://github.com/MARKjotep/yvee/actions/runs/46588628545)
passed for candidate commit `ad0a5629755691d68a3b563d1135dd121f3d4ec3`.
That result is evidence for that commit; future changes need their own run.

The latest recorded local browser evidence used Playwright `1.65.1` and its
Chromium `159.0.8154.6`, Firefox `159.0`, and WebKit `27.2` targets. The
configured non-benchmark Playwright suite passed 159 tests across those
projects in the recorded run. The CI workflow installs browser builds selected
by the lockfile's Playwright version; these test-tool versions describe the
current evidence, not an ongoing promise to support every release of those
browsers. See [browser interaction and accessibility evidence](accessibility.md)
for test coverage and manual-check limits.

The package does not declare a Node.js engine range. Its current CI Node and
Bun versions and the locally exercised consumer paths are useful reproduction
targets, but they do not define the complete set of compatible runtimes. Older
runtime versions have not been established as supported by this policy.

## Platforms not established by this evidence

Playwright's WebKit project is evidence for its configured WebKit build only.
It does not establish support for installed Safari, Safari on iOS, other mobile
browsers, Android, or embedded WebViews. Real-device behavior, real platform
IME input, and manual assistive-technology checks have not been established by
the automated suite. Consult the [accessibility guide](accessibility.md) for
the current manual-check list.

No browser, runtime, operating-system, or accessibility certification is
claimed. Yvee does not promise compatibility beyond the environments and
package paths named by current evidence.

## 1.0 package and API compatibility

For Yvee 1.0, the supported package boundary is the `yvee` root and its
`yvee/jsx-runtime` and `yvee/jsx-dev-runtime` subpaths. Internal source paths
are not public API. Existing compatibility aliases, including `QState` and
`eventStream`, remain available in 1.0; no removal dates are set. No breaking
API cleanup is planned for the 1.0 release. The `$` helper remains part of
Yvee's current root export; extraction to `@yvee/x` is deferred and is not part
of 1.0. This records the approved 1.0 scope and does not set a general semver
policy or schedule future removals.

## Reporting issues

For security concerns, follow the private contact options in the repository's
[security policy](../SECURITY.md). Use the [public issue tracker](https://github.com/MARKjotep/yvee/issues)
for non-sensitive bugs. Include the Yvee version and relevant runtime, browser,
and operating-system versions when reporting a reproduction.
