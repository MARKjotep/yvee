# Yvee 0.2.0 release process — draft

**Status: Candidate process only.** This document replaces the old 1.0 process
as the active release checklist. It does not authorize a commit, tag, workflow
dispatch or publication. Yvee 0.2.0 is pre-1.0 and carries no 1.0 stability
promise.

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

The local `0.2.0` pack is a dirty-worktree rehearsal only. Hosted CI on a clean
candidate, final notes approval, exact artifact approval and publication have
not occurred. The owner must approve the exact artifact and destination before
any npm publish operation.
