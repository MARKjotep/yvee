# Archived: Yvee 1.0 release-notes draft

**Archived December 2, 2026.** The active candidate is `0.2.0`; see the
[0.2.0 release-notes draft](release-notes-0.2.0-draft.md). This file is
preserved for future 1.0 planning and is not an active release gate.

# Yvee 1.0 release notes — draft, not approved

**Status:** Archived review draft only. Yvee 1.0 has not been approved or
published. This draft was prepared while the package version was `0.1.7`; the
active local candidate is now `0.2.0`. These notes do not describe or announce
the current release candidate.

## Candidate highlights

- Automatic JSX is available through `yvee/jsx-runtime` and
  `yvee/jsx-dev-runtime`; classic JSX using `dom` and `frag` remains supported.
  The component contract keeps children as rest arguments and `key` in the
  attribute object.
- The package root documents the supported application API across routing and
  guards, reactive state and disposal, server rendering, browser storage and
  network helpers, DOM rendering, and emitted asset deployment.
- The package build emits JavaScript and CSS artifacts. Deploy the complete
  output graph together and serve CSS separately; no CSS aggregation step is
  required by Yvee.
- State can opt into a per-drain notification limit with an actionable typed
  error, while the default remains unlimited. SSR bootstrap ownership,
  request-scoped browser CSRF caching, per-root cleanup, nested-app head
  ownership, and Unicode route matching have additional isolation and
  regression coverage in the current candidate.
- `QState` and `eventStream` are deprecated but remain available. The current
  API documentation describes their alternatives and behavior. They remain
  available through 1.0; no removal dates or general semver deprecation
  schedule are set.
- The `$` DOM query/wrapper utility remains in Yvee's root exports. The
  proposed `@yvee/x` extraction is deferred; it has not shipped and no
  migration command or compatibility shim is available.

## Compatibility and limitations

The supported package boundary is the `yvee` root and its two automatic JSX
subpaths. Repository source aliases and internal maps are not package
contracts. Consumer builds need a TSX/module/asset-capable build system; Yvee
does not provide a framework CLI or bundler plugin. State equality defaults to
`Object.is`, and state-rendered child replacement does not promise keyed DOM
reconciliation. Application-specific data migrations, deployment layouts,
and browser support beyond the tested matrix need their own checks.

The current candidate keeps the public compatibility aliases described above
and preserves separately emitted CSS. Read the [build and migration rehearsal](build-and-migration.md)
before trying a local candidate against an application. The application's
migration and rollback steps have not yet been exercised against an existing
customer application.

## Local verification evidence

The latest recorded local run passed 313 Bun tests with 1,640
assertions, source and consumer TypeScript checks, the asset build check, the
package build, packed npm and Bun consumer checks, and all 162 configured
Playwright tests across Chromium 159.0.8154.6, Firefox 159.0, and WebKit 27.2.
The 162 includes three isolated benchmark diagnostics; the preceding
non-benchmark matrix passed 159/159. Timings are diagnostic, not release
budgets. The [packed-consumer checker](../scripts/check-packed-consumer.ts)
exercises tarball installation and runtime/type contracts, and the
[asset-build checker](../scripts/check-asset-build.ts) inspects emitted output.
The [CI workflow](../.github/workflows/ci.yml) pins Node 24.22.1 and Bun
1.4.5 and installs Playwright 1.65.1. Hosted run
[46588628545](https://github.com/MARKjotep/yvee/actions/runs/46588628545)
passed candidate commit `ad0a562`; the policy-document updates are not part of
that run. These are observed test environments, not a broad compatibility
guarantee.

See the [approved support policy](support-policy.md) for tested targets and
explicitly unverified environments. It does not make a broad compatibility
promise beyond current evidence.

## Upgrade and rollback

No 1.0 package is available from a registry. Application maintainers can
rehearse with a local build and packed tarball in a disposable branch or
worktree, then run their own type, test, production build, deployment, and
rollback checks. The detailed procedure is in [Build and migration notes](build-and-migration.md#10-candidate-upgrade-rehearsal).
Do not treat repository checks as proof that an application migration has
already happened.

## Release decision

This release-notes draft still requires release review and approval. It does
not authorize publication or define a general semver policy beyond the
approved 1.0 compatibility scope.
