# Yvee 0.2.6

**Status: prepared for owner-led npm publication.**

This patch adds opt-in mirrored CLI output for apps that bring their own HTTP
server, such as Rossa. Set `"outputMode": "mirrored-universal"` in
`yvee.config.json` and run `yvee build`. The server imports the compiled
`client/index.js` for SSR, and the browser loads that same file to hydrate.
Page CSS and lazy JavaScript chunks stay near their source-relative paths.
Compile CSSX first and link each compiled page stylesheet from that route's
head.

The existing split build remains the default. Mirrored mode uses file-mode CSS;
it does not implement a separate server bundle, `start`, `dev`, or CLI
prerendering. It keeps one active output tree: an unsuccessful build preserves
the previous output. If you need open tabs to survive a deploy, retain the old
hashed assets separately. See the
[CLI host guide](../tools/yvee-cli/README.md#mirrored-output-for-an-existing-http-host)
for serving and caching rules.

The package also ships an editor schema for `yvee.config.json`. A new
starter links it automatically; existing apps can add the
[`$schema` reference](../tools/yvee-cli/README.md#editor-autocomplete).

## Release

Use Bun 1.4.5 and the frozen lockfile. The manual candidate workflow takes the
reviewed commit SHA and `package_version: 0.2.6`. It builds and attests a
candidate, but does not publish. Follow the
[manual release procedure](release-process-0.2.0.md#manual-publication), and
publish only the reviewed `yvee-0.2.6.tgz`.
