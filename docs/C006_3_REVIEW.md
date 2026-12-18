# C006.3 acceptance review

## Review path

Launch with Node 24 using `npm run build && npm start` and open the printed loopback address. For isolated review set `CIRCUITS_DATA_DIR` to a new owner-only directory and `PORT` to an unused port.

1. Open Settings from the bottom of the rail. Search for **Active time limit**, enter 45 and press Enter. Check the effective value and source.
2. Restart the server using the same data directory. Reopen Settings and verify 45 remains. Reset the field and verify 300 and Built-in default. Change both execution fields, then reset the category.
3. Set a temperature fallback under Inference. Select a profile to inspect its effective value and source. Profile, node and connected values override the fallback. Inspect recorded generation in Node Focus after an authorized run or use the deterministic tests.
4. Open an existing workflow with an explicit execution budget. Open Settings → Execution and verify the workflow override. Change the application defaults and confirm the workflow remains unchanged. In Execution budgets, choose Use application defaults to remove the override.
5. Choose Models in the rail. Verify the same Settings window opens on Models & Providers. Existing profile editing and explicit destination trust remain available. Saving makes no request.
6. Open Storage and export preferences. Inspect the JSON for registered overrides only. Check that credentials, endpoints, trust and private resources are absent.
7. Repeat at 1280 × 800 and 1920 × 1080. Check keyboard navigation, Escape, field errors and category reset.

## Production captures

| 1280 × 800 | 1920 × 1080 |
|---|---|
| [Execution settings](images/c0063/settings-1280.png) | [Execution settings](images/c0063/settings-1920.png) |

Captures use the production build and isolated local data. Reproduce with `CAPTURE_C0063=1 npm run test:e2e -- tests/e2e/settings.spec.ts --workers=1`.

## Verification

Node 24.24.0 and npm 11.21.3 on macOS.

| Command | Result |
|---|---|
| `npm ci --offline` | PASS in a clean checkout, zero reported vulnerabilities. npm warned about esbuild and fsevents install scripts. |
| `npm run check` | PASS, lint, typecheck and 143 tests in the clean implementation commit. The working tree with parallel node-property changes passed 145 tests. |
| `npm run build` | PASS in the clean checkout and working tree, existing Vite large-chunk warning. |
| `node scripts/verify-c0063-restart.mjs` | PASS, production UI retained 73 seconds across server restart and reset to 300. |
| `CAPTURE_C0063=1 npm run test:e2e -- tests/e2e/settings.spec.ts tests/e2e/provider-limits.spec.ts --workers=1` | PASS, 7 tests and both desktop captures. |
| `npm run test:e2e -- --workers=1 --max-failures=8` | PASS, 129 tests, one opt-in recording capture skipped. |

The initial full browser run passed 127 tests and failed one provider-status selector, with one optional capture skipped. The Settings footer now uses a polite live region without the status role. The focused tests and final full suite passed. Integration tests use local deterministic fixtures to verify field precedence, stale plan rejection, snapshot stability and secret exclusion. The clean implementation commit was tested from a Git archive in a separate directory.

## Limits

Settings export currently has no import operation. Workspace panel state and viewport retain their existing owners. The profile preview excludes node and connected overrides until a run resolves them. Provider compatibility and live model behavior require separate owner-authorized testing. Independent owner visual acceptance remains pending. C006.4 has not started.
