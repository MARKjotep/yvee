# Yvee 0.2.0 release process — draft

**Status: Candidate process only.** This document replaces the old 1.0 process
as the active release checklist. It does not authorize a commit, tag, workflow
dispatch or publication. Yvee 0.2.0 remains pre-1.0 but adopts the
owner-approved API stability and deprecation policy in the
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
4. Review the 0.2.0 changelog/release-notes draft and migration limitations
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
and provenance attestation do not close the roadmap, lift the publication hold,
approve the package, or publish it. Publication remains a separate manual
owner decision after the complete checklist and final artifact review.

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

## Current readiness

The previous candidate `dc3b61b498b9357f5d61cd2f307dfbe833ddcec6` failed
[hosted CI run 47379114252](https://github.com/MARKjotep/yvee/actions/runs/47379114252)
at the then-enforced 38,514-byte gzip cap (the measured bootstrap was 48,320
bytes), so later package and browser steps were skipped. The owner has since
directed removal of the cap. Size comparisons are now informational, and a
refreshed hosted run is required to obtain package and browser evidence for the
updated candidate.

Protected environment configuration and artifact attestation are not verified.
The candidate branch contains `release-candidate.yml`. The protected environment
settings still need verification before dispatch. Keep the attestation job
undispatched until the required reviewers, self-review prevention, and branch
restrictions are confirmed.
No candidate attestation, publication approval, tag or npm publication has
occurred. The earlier CSS failure on `fe8c21b0da47919c6ba1a5c3a86b15d0fbceb45b`
did not recur on candidate `9e0e3fcd919dd7d071ef5972f57fe1182dba9f21`; its
original trace remains unavailable.

Use the active roadmap handoff under `.ai/` for the local baseline, open
engineering gates and current candidate status. The owner must approve the
exact artifact and destination before any npm publish operation.
