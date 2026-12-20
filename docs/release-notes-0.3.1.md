# Yvee 0.3.1

## Mirrored builds with linked dependencies

When a package resolves outside both `sourceRoot` and the app’s
`node_modules`, the CLI now reports the resolved file and names the package
when it can match the file to an import. This can happen when a workspace
hoists a package or links the entire `node_modules` directory elsewhere.

Install the dependency physically in the app’s own `node_modules`. For local
Yvee development, link just `node_modules/yvee` to the built checkout and run
the app’s installed Yvee CLI. See the [linked dependency guide](../tools/yvee-cli/README.md#linked-dependencies-in-mirrored-builds).

The same import rules apply as in 0.3.0. A rejected build leaves the active
output untouched. The shared browser and server entry remains `client/index.js`.
No application code or configuration changes are required to upgrade from 0.3.0.
