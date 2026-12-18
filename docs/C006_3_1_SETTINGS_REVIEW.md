# C006.3.1 — Settings UI Polish

## Changes

Settings categories now appear in Application, Intelligence, Execution, Data and Information groups. The shared outline icon library supplies consistent 18-pixel icons. Search remains above the navigation. The current category has a quiet background and a cyan accent.

Setting rows place the description on the left and the control on the right. Boolean values use switches. Value sources appear for overrides or through the adjacent information control. Reset appears for modified values. The window sizes to its content within the viewport and scrolls long pages. The existing provider form keeps its save and test actions visible while scrolling.

The settings registry, API, persisted values, provider contracts and execution precedence are unchanged. New categories without a presentation group appear under Other.

## Production comparison

Matched captures use the same isolated local profile, production build and viewport. The baseline is C006.3 at `67d1591`. No provider request is made.

| Page | 1280 × 800 before | 1280 × 800 after | 1920 × 1080 before | 1920 × 1080 after |
|---|---|---|---|---|
| General | [Before](images/c00631/before/general-1280.png) | [After](images/c00631/after/general-1280.png) | [Before](images/c00631/before/general-1920.png) | [After](images/c00631/after/general-1920.png) |
| Inference | [Before](images/c00631/before/inference-1280.png) | [After](images/c00631/after/inference-1280.png) | [Before](images/c00631/before/inference-1920.png) | [After](images/c00631/after/inference-1920.png) |
| Models & Providers | [Before](images/c00631/before/models-1280.png) | [After](images/c00631/after/models-1280.png) | [Before](images/c00631/before/models-1920.png) | [After](images/c00631/after/models-1920.png) |

Run `node scripts/capture-c00631.mjs after` after building to reproduce the current captures. For the baseline, build a separate copy of the C006.3 commit and set `SMYS_CAPTURE_BUILD_ROOT` to that directory when running the script with the `before` argument. The script starts a private temporary data directory and removes it on exit.

## Visual review

The baseline used the same ungrouped navigation and full-height window on every page. General left a large empty area. The new window fits the navigation and page content within the available height. Inference retains its profile preview and value priority. Models retains the existing controls and shows profile actions at the bottom while the form scrolls. Both sizes were inspected visually.

## Manual acceptance

1. Open Settings. Check the five groups, outline icons and active selection. Search for temperature and clear the search.
2. Use Tab to reach the categories. Use Up, Down, Home and End to navigate. Toggle Interface animations with Space and check the value after reopening Settings.
3. Inspect a value source with its information control. Edit a value and check that its source and Reset appear. Reset it and verify the default.
4. Open Models from the workspace rail. Select a profile, scroll the form and check Save profile and Test connection remain reachable. Saving alone makes no request.
5. Press Escape and verify focus returns to the opener. Repeat at both desktop sizes.

## Verification

Node 24.24.0 on macOS.

| Check | Result |
|---|---|
| `npm ci --offline` | PASS in a clean temporary copy. |
| `npm run check` | PASS, 143 tests in the clean copy and 145 in the working tree. |
| `npm run build` | PASS, existing Vite large-chunk warning. |
| `node scripts/verify-c0063-restart.mjs` | PASS, preference persisted across server restart and reset. |
| `npm run test:e2e -- tests/e2e/settings.spec.ts tests/e2e/provider-limits.spec.ts --workers=1` | PASS, 8 tests. |
| `npm run test:e2e -- --workers=1 --max-failures=8` | PASS, 130 tests and one opt-in capture skipped. |

The focused tests cover search, source disclosure, validation, reset, keyboard navigation, switches, persistence and existing provider controls. An initial run found a duplicate heading in the new navigation groups. The group labels now use accessible groups and the focused and full suites passed.

## Limits

The provider form retains its existing fields and behavior. Independent owner visual acceptance remains pending. C006.4 has not started.
