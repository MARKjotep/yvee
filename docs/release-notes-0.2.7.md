# Yvee 0.2.7

**Published December 12, 2026.** [npm: yvee@0.2.7](https://www.npmjs.com/package/yvee/v/0.2.7).

This patch trims the code retained by state-only imports without changing
public entry points. In the Bun 1.4.5 fixture, state-only JavaScript fell
from 15,797 to 2,833 gzip bytes. A mirrored app still needs routing and
rendering: the first route fell from 50,914 to 50,689 gzip bytes. These
are fixture measurements, not predictions for every app.

## Mirrored builds

Use the app’s installed CLI to build against a Bun-linked Yvee runtime.
For a real client directory instead of a symlink, add this configuration:

```json
{
  "outputMode": "mirrored-universal",
  "browserEntry": "src/index.tsx",
  "clientCleanup": {
    "keepExact": ["CNAME", "robots.txt"],
    "keepSuffix": [".html"]
  }
}
```

**Only use direct output on a dedicated, disposable output directory.**
After a successful build, all unmatched files are removed. Matching is
case-sensitive by filename at any depth. An empty object keeps nothing.
This directory swap has a brief gap; omit the option to keep the default
atomic symlink behavior. The CLI rejects source overlap, reserved path
segments regardless of case, incorrect directory spelling and unsafe
retained files. A retained file that collides with generated output makes
the build fail without replacing the working client. See the [CLI guide](../tools/yvee-cli/README.md)
for the sidecar manifest path, collision handling and switching back.
The default split build is unchanged.

## Release provenance

Source revision [9dbf47c](https://github.com/MARKjotep/yvee/commit/9dbf47c)
passed [CI](https://github.com/MARKjotep/yvee/actions/runs/48939315718) and the
[release candidate attestation](https://github.com/MARKjotep/yvee/actions/runs/48939331839).
The published npm tarball matches the independently verified archive:

```text
f780a505a1f79992f2e90c9fdf72135721ffca2b037931b66746e50007200af8  yvee-0.2.7.tgz
```
