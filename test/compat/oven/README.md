# Optional Oven compatibility checks

This isolated fixture pins Oven for its legacy file-loaded CSS and asset checks.
The root library package, examples, and normal checks do not install it.

```sh
(cd test/compat/oven && bun install --frozen-lockfile)
bun run scripts/check-oven-asset-hashing.ts
bun run scripts/check-oven-app-asset-preset.ts
bun run scripts/check-oven-app-asset-browser.ts
```

These are opt-in compatibility checks and not deployment tests. The browser
check needs the repository's installed Playwright browsers. The known
file-loaded CSS URL limitation and explicit copy recipe are documented in
[assets and deployment](../../../docs/assets.md).
