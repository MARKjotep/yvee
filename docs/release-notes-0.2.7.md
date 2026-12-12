# Yvee 0.2.7

**Status: candidate for owner review, not yet published.**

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
atomic symlink behavior. See the [CLI guide](../tools/yvee-cli/README.md)
for the sidecar manifest path, collision handling and switching back.
The default split build is unchanged.

## Release

Use the [manual release procedure](release-process-0.2.0.md#manual-publication).
Run the candidate workflow for the reviewed commit and version 0.2.7.
Only publish the owner-approved, verified archive.
