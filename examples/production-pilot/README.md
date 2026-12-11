# Local tasks pilot

A small staging-only Yvee application running on Bun, with a local SQLite task store. It supports task creation, title filtering, completion/reopening, server-rendered `/tasks` and `/tasks/:id`, browser hydration, and `/healthz`. It is **not a deployed or production-ready application**: it has no authentication, authorization, CSRF protection suitable for untrusted networks, TLS, rate limiting, an operated backup/retention policy, production metrics, or operator agreement. Do not expose it to a network, use real personal data, or treat this as a production deployment.

The host is `Bun.serve` bound to `127.0.0.1`; it does not yet integrate Rossa. Yvee is used through its published browser and server APIs. The app uses `bun:sqlite`, and its request logs contain method, status and duration only, not URLs, task titles, or request bodies. Errors are intentionally generic. Database path must be explicitly set and is resolved relative to the process's working directory; **use an absolute path outside any build generation**.

## Reproduce with an authorized local tarball

Requires Bun 1.4.5, a trusted Yvee CLI tarball, and an empty disposable workspace. From that workspace, copy this example and install the Yvee tarball plus the dev dependencies with your normal locked/offline workflow. For the tested local artifact:

```sh
cd /path/to/disposable/production-pilot
bun add --offline --ignore-scripts /path/to/yvee-0.2.4.tgz
bun install --frozen-lockfile
bun run typecheck
GEN_A="$(./node_modules/.bin/yvee build --root . --base /portal)"
YVEE_PILOT_DB=/absolute/disposable/tasks.sqlite bunx --no-install yvee start "$GEN_A" --port 43877
```

The dev dependencies need to be present in the local cache for an offline install. If the tarball is unavailable, ask its builder for the exact file rather than fetching or publishing another version. The tested tarball SHA-256 is recorded in T903; do not assume another file with the same version is identical.

Open `http://127.0.0.1:43877/portal/tasks`; create a task, filter it, and mark it complete. The health endpoint is `/portal/healthz`. Use a separate test-only database for each unrelated run. Stop the server before changing generations. To rehearse rollback, make a reversible source change in the disposable workspace, build `GEN_B`, start B with the same absolute database path, verify the task, then stop B and start the retained A by its exact path. Keep the data directory independently from the generation directories. This tests process-level rollback, not schema migrations or concurrent deployments.

## SQLite backup, restore, and schema checks

The server only initializes an empty database or adopts the exact original
pilot schema. It records schema version 1 and refuses foreign, changed, or
future schemas rather than silently rewriting them. Older prototype files must
be opened by this version before they can be backed up by this tool.

```sh
# Use an existing private directory and a NEW destination name each time.
bun run db backup /absolute/data/tasks.sqlite /absolute/private-backups/tasks-checkpoint.sqlite
bun run db restore /absolute/private-backups/tasks-checkpoint.sqlite /absolute/rehearsal/tasks.sqlite
bun test ./tools/db.test.ts
```

The backup uses SQLite to include committed WAL data, verifies integrity, and
writes a private file without overwriting an existing one. Restore creates a
separate database for rehearsal; it will not replace an in-use file. For actual
rollback, stop writes before changing the database pointer, keep the original
file, then verify `/healthz` and a known synthetic task in the restored copy.
Keep backups outside build generations and arrange approved, encrypted,
off-host retention separately.

## Staging handoff (not deployed)

Before exposing the pilot, record the staging hostname, operator, allowed
audience, base path, access and TLS controls, persistent data directory, backup
owner/retention, and approved observation window. Keep the origin bound to
loopback and deny direct external access; do not put a public reverse proxy in
front of this prototype without authentication and an approved host design.
Confirm health and an end-to-end synthetic task on the exact generation. Use
method/status/duration logs to watch errors and latency, and rehearse rollback
with a separate restored database. No live tenant data or credentials are
needed for the local rehearsal.

Before any real pilot, a named operator must choose a host, audience, base path, observation window, logging/alerts, backup/restore and schema-migration policy, and explicitly authorize deployment. Security and privacy review, Rossa integration if desired, production-like staging, and a verified start/rollback procedure are still required.
