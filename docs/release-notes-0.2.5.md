# Yvee 0.2.5

**Status: prepared for owner-led npm publication.** The attestation workflow
builds and records a candidate; it does not publish to npm.

## What changed

- The npm package now includes the Bun application CLI: `yvee build`,
  `yvee start`, `yvee new`, and `yvee dev`. The starter supports server
  rendering, hydration, and nested mounts. Dev mode rebuilds and restarts;
  it does not provide HMR. Running the CLI requires Bun 1.4.5.
  CSS emits as standalone files by default, with imported URLs for HTML links.
  Use `--css bundle` to opt into Bun’s CSS bundling. Set `css` in
  `yvee.config.json` to keep the choice. The same config accepts independent
  `external.browser` and `external.server` lists.
- Opt in to static HTML export with `yvee build --prerender`, a configured
  renderer and origin, and an explicit list of public route paths. The
  export includes the assets it needs and does not start the SSR server.
- The package and repository examples use direct Bun builds. The library
  still emits its existing JavaScript and TypeScript entrypoints. Legacy Oven
  asset checks can be installed separately.
- Keyed lists no longer retry a stale initial snapshot after an async row
  factory changes the source. The renderer also retires detached keyed
  owners without prematurely disposing a branch parked for rollback.
- The loopback tasks pilot now supports versioned SQLite storage, verified
  backups while running, and restore into a new file. This does not deploy
  the pilot or make it ready to expose publicly.

## Candidate and publication

Use Bun 1.4.5, the frozen lockfile, and a clean reviewed commit. The manual
candidate workflow requires the exact `source_sha` and
`package_version: 0.2.5`; it uses the same tarball for the file list, digest,
upload, and attestation. For the repository’s approval and review policy, see
the [manual release procedure](release-process-0.2.0.md#manual-publication).

Publish only the reviewed `yvee-0.2.5.tgz` using the maintainer’s npm account.
Do not publish the earlier local `0.2.4` test archive. Publication does not
deploy an application or change npm access settings.
