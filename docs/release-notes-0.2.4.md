# Yvee 0.2.4 release notes

The package build preserves tree-shaking hints for the `local` and `session` browser storage exports. Consumer builds can drop those exports and their implementation when they are unused. Apps that import storage retain the same API.

In a one-route Bun production fixture, the minified browser bundle fell from 166,236 to 163,480 bytes. Brotli size fell from 43,594 to 42,903 bytes. The packed consumer checks cover both unused and used storage. [Platform entries](platform-entries.md#build-output-and-measured-graphs).
