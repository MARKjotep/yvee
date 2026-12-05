# Yvee 0.2.0 release process

This document records the 0.2.0 handoff and the manual release procedure.
Yvee 0.2.0 adopts the API stability and deprecation policy in the
[migration guide](build-and-migration.md#compatibility-and-migration).

## Candidate preparation

1. Select one reviewed source commit. Require a clean worktree and record the
   full commit ID, Bun/Oven versions and lockfile digest.
2. Run the release plan's local gates and a hosted CI run against that exact
   commit. Record commands, browser versions, skips and failures.
3. Build and pack from that commit in isolated scratch space. Record the
   package version, tarball SHA-256, file list and registry integrity metadata
   when available. Verify all declared runtime and declaration exports and
   ensure there are no bundled runtime dependencies or source maps.
4. Review the changelog, release notes and migration limitations
   against the candidate. Do not claim equivalence to the published 0.1.7
   package from the local Git source snapshot.
5. Present the exact source commit, tarball digest, file list, test record,
   provenance status and npm destination/tag to the owner for explicit
   publication approval.

Production bootstrap and route sizes are recorded by
`bun run scripts/report-production-app-size.ts` for review. The size comparison
is informational; CI and candidate checks enforce no byte cap. Timing
benchmarks remain separate from package correctness and publication approval.

## Protected candidate workflow

`.github/workflows/release-candidate.yml` is a manually dispatched candidate
check. It accepts a full commit SHA that must match the workflow's selected ref,
runs the local acceptance gates, creates the `yvee-0.2.0.tgz` package without
lifecycle scripts, and records the source SHA, tool versions, lockfile digest,
file list and tarball digest. The tarball is attested in a separate
`release-candidate` environment job. No npm credential, tag, GitHub Release or
publish step is present.

Before using the workflow, land the reviewed workflow file on GitHub's default
branch; a `workflow_dispatch` workflow must exist there before GitHub will
offer or accept a manual dispatch. Then configure the `release-candidate`
environment in GitHub settings with the package owner as a required reviewer,
prevent self-review, and restrict deployment branches to the protected release
branch. Do not add an npm token to the environment. GitHub environment
protection is repository configuration and is not established by the workflow
file alone.
GitHub's current [environment protection rules](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments#deployment-protection-rules)
support required reviewers and branch restrictions; [artifact attestations](https://docs.github.com/en/actions/how-tos/secure-your-work/use-artifact-attestations/use-artifact-attestations)
use narrowly scoped OIDC and `attestations: write` permissions.

Dispatch this workflow only for an explicitly authorized, committed candidate
and after the environment protection rules are configured. A candidate check
and provenance attestation provide evidence for the owner's separate manual
publication decision.

## Manual publication

After approval of that exact candidate and destination, a human operator may
publish the reviewed tarball using the configured npm account. No ordinary CI
or audit command may publish automatically. Keep credentials out of the repo
and reports. After publication, retrieve the registry artifact and compare its
version, integrity and package file list to the approved candidate. Report any
mismatch and stop further rollout.

## Rollback and incident handling

`0.2.0` is a new package version; normal npm publication cannot be undone by
overwriting the same version. If the package has a release defect, follow npm's
unpublish policy only when applicable and owner-approved, otherwise publish a
corrected new version and communicate the issue. For applications consuming
the package, restore the prior dependency/lockfile, rebuild, and deploy the
matching complete JS/CSS/asset bundle. Yvee does not reverse application data
migrations.

## 0.2.0 release record

On December 5, 2026, the owner reported completing publication. A public npm
check that day returned HTTP 404 for `yvee@0.2.0`, with `0.1.7` still on the
`latest` tag. Public availability and registry artifact integrity remain
unverified. [npm version metadata](https://registry.npmjs.org/yvee/0.2.0)

The local handoff tarball was packed from main commit
`78a8ca6216bae6625d135e06f4ac06d1df2fa126`. Its 17 files matched that commit.
Its SHA-256 was
`eeb39caf12d96e9ef085ec84b3cc2aaf5e22bd7c870e6f81e8314808e843e6c4`.
The later benchmark cleanup changed repository files outside the package.

[Hosted run 47384085149](https://github.com/MARKjotep/yvee/actions/runs/47384085149)
passed the package checks through reproducible packing and was canceled during
browser setup. The earlier
[run 47379114252](https://github.com/MARKjotep/yvee/actions/runs/47379114252)
failed at the since-removed gzip size cap. Protected environment settings
and artifact attestation remain unverified.

## Follow-up: 0.2.1

The unpublished 0.2.1 candidate adds per-level region memory, managed SEO,
route-backed sitemap rendering, committed route analytics and document
language support. The first 0.2.1 publication attempt was rejected because the
registry credentials were unauthorized; the version remains available. A
replacement 0.2.1 package has been prepared from the integrated feature commit.
See the [0.2.1 release record](release-process-0.2.1.md#yvee-021-release-record)
for both candidate artifacts, current local gates and remaining release steps.
