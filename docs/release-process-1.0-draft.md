# Archived: Yvee 1.0 release-process draft

**Archived December 2, 2026.** The active release process is
[release-process-0.2.0.md](release-process-0.2.0.md); this file remains as
future 1.0 planning material and is not the current release gate.

# Yvee 1.0 release process draft

**Status: Draft for owner review.** This file is an internal preparation
document. It does not approve a 1.0 release, authorize publication, establish
credentials or replace the release platform's protected-environment controls.
The release hold remains in effect until the owner approves the candidate and
the required controls are available.

## Candidate source and approval

1. Select a reviewed source commit after the roadmap's release-blocking items
   and owner decisions are resolved. Record the full commit ID, package version,
   tool versions and lockfile hash in the candidate record.
2. Require a clean worktree at that commit. Do not create a release artifact
   from a dirty checkout or from a different revision than the one reviewed.
3. Run the approved clean frozen install, unit, type, docs, build, packed
   consumer and browser acceptance commands. Record each command, result and
   browser/tool version. A local pass is not a hosted CI result.
4. Build and pack from the selected commit in an isolated directory. Record the
   tarball's SHA-256 and package file list. Confirm the tarball metadata and
   embedded version, and inspect that no private files, credentials or source
   maps were included unintentionally.
5. Before any publication, the owner must approve the exact source commit,
   package contents, release notes and destination. Publication must be a
   deliberate manual action in a protected environment with narrowly scoped
   credentials; no audit or ordinary CI workflow should publish automatically.
6. When the hosting platform supports attestations, generate provenance for
   the exact artifact from the approved commit and retain the attestation beside
   the release record. Until this is implemented and independently checked,
   mark provenance unavailable and keep the release gate open.

## Release candidate record

For each candidate, record:

- candidate version and full source commit ID;
- lockfile digest and build/runtime tool versions;
- validation commands and hosted run identifier, when one exists;
- tarball file list, SHA-256 digest and provenance/attestation reference;
- release notes and owner approval reference;
- publication destination, operator and timestamp after an approved release.

Never invent a hosted run identifier or provenance link for local evidence.
Keep credentials and private tokens out of this record.

## Rollback procedure

1. Identify the last known-good package version, source commit, tarball digest,
   and deployed app bundle set.
2. Stop rollout and restore the previous complete application release:
   entry modules, shared and dynamic chunks, CSS and referenced assets must
   come from the same build. Do not mix old entry modules with new chunks.
3. Keep old content-hashed chunks available while cached pages may still
   request them. Restore the previous asset base/path configuration along with
   the bundle set.
4. Restore application data from the application's backup or use its own
   tested reverse migration. Yvee does not roll back application data changes.
5. Run the same route, rendering, asset and health checks used for candidate
   acceptance. Record the trigger, restored revision, operator, result and any
   remaining user impact.

This procedure is a proposed checklist, not an exercised production rollback.
Rehearse it in a disposable environment before relying on it.

## Deprecation and compatibility gate

Do not remove or change a public API as part of a future 1.0 release until the
owner-approved ADR-19 policy, freeze inventory, affected imports, replacement
behavior and migration evidence are reviewed together. The policy and tier
scope are approved; the final 1.0 freeze record remains open. This future 1.0
gate does not apply to the active 0.2.0 release. Existing compatibility aliases
remain in place; this archived draft assigns no 0.2.0 stability promise.

## Current readiness gaps

The repository has local build and packed-consumer evidence, but no protected
release workflow, scoped publication credential setup, CI-produced artifact
attestation, or verified source-commit-to-artifact provenance. No release
candidate has been approved or published. See the [support policy](support-policy.md),
[build and migration guide](build-and-migration.md), and the [unapproved 1.0
release-notes draft](release-notes-1.0-draft.md) for bounded evidence and scope.
