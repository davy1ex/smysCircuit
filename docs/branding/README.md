# SMYS Circuits brand assets

The lavender S-circuit is the project mark. The vector preserves the five terminals and connected circuit shape from the supplied artwork. The source PNGs are kept in [source](source/) for reference.

## Assets

| File | Use |
|---|---|
| [mark.svg](../../apps/web/public/brand/mark.svg) | Transparent mark for the workspace header and other dark surfaces |
| [PNG favicons](../../apps/web/public/favicon.png) | Transparent browser tab icons at 16, 32 and 48 pixels, with an enlarged dark violet mark |
| [favicon.svg](../../apps/web/public/favicon.svg) | Scalable dark tile for other uses |
| [favicon.ico](../../apps/web/public/favicon.ico) | Browser fallback with 16, 32 and 48 pixel images |
| [PNG icons](../../apps/web/public/brand/) | 16, 32, 48, 180, 192 and 512 pixel tiles for touch and application surfaces |
| [Web manifest](../../apps/web/public/site.webmanifest) | Browser application name, colors and icon references |

The mark uses lavender `#ae91ff` and the tile uses `#101421`. Keep clear space around the mark and retain the dark tile for small icons. The manifest supplies icon metadata without adding offline support.

## Maintenance and review

Run `node scripts/generate-brand-assets.mjs` with Playwright Chromium or the installed macOS Google Chrome to regenerate the vector and raster files. The script uses the geometry and colors in its source. Review the generated files before committing.

Build and launch the app, then check the header at normal and narrow widths, the browser tab icon and the touch icon URL. The production browser test checks the header and served icon assets. Browser favicon caching can require a fresh tab.

The supplied artwork and derived icons have separate rights considerations. See [Third-party notices](../../THIRD_PARTY_NOTICES.md) for the current review status.
