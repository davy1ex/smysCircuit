# Testing

Use Node 24 and npm. Run from the repository root.

```sh
npm ci
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
```

npm test includes architecture, unit and integration tests. tests/architecture/layers.test.ts checks selected import rules and registry dispatch. tests/unit covers graph validation, context and execution-view reducers. tests/integration/circuit.test.ts uses temporary SQLite and tests/fixtures/provider.ts for loopback HTTP responses, failure, cancellation, revision conflicts, isolation, trust and extension execution. Browser tests use the production build and isolated server through scripts/e2e-server.mjs. Playwright needs Chrome or its installed Chromium.

Tests make no live provider calls. Loopback listeners and browser processes require local permission. The initial sandbox run failed with EPERM on listen. See [STATUS](STATUS.md) for the successful permitted run and environment. Browser tests do not establish physical trackpad behavior, remote provider compatibility or owner acceptance.

Manual review should cover keyboard and pointer wiring, canvas pan/zoom on actual trackpad hardware, side-by-side viewers, private transfer consent, stale results and workflow switching. Live inference requires separate owner approval.

## Workspace checks

workspace.spec.ts covers WS-01 through WS-09 with isolated workflows and loopback streaming. graph-clipboard.test.ts checks identity remapping, disabled edges and invalid fragments. circuit.test.ts checks deletion, duplicate bindings and history isolation, and example validation. Set CAPTURE_C0023=1 when running the browser suite to refresh the workspace screenshots.

## C003 checks

The interlock unit and integration tests cover action validation, durable continuation and a real local process restart. The production browser tests exercise both examples, workspace switching, reload and scoped Stop. Set `CAPTURE_C003=1` for fixture screenshots and request evidence. All inference uses the loopback fixture.

## C003.5 checks

The operator unit tests validate manifest references and portable examples. Integration tests cover exposure roundtrips and existing provider and durable interaction boundaries. Production browser tests cover expanded editing, live output, mode switching, human actions, history, stale results and all examples. Run `CAPTURE_C0035=1 npm run test:e2e -- tests/e2e/operator.spec.ts` to regenerate the review screenshots with the local deterministic fixture. No live inference is required.

## C003.5.3 checks

Run the standard clean install, lint, typecheck, test, build and browser commands. The provider runtime integration test uses real loopback HTTP with a manually advanced clock. It verifies successful generation at 180 seconds of virtual time, progress and reasoning deltas, hard and idle deadlines, keepalives, cancellation and timer cleanup. A separate integration test checks persisted limits, partial evidence and skipped downstream work. Migration tests open a legacy SQLite profile. Existing interlock, workspace and operator browser tests remain in the full suite.

Set `CAPTURE_C00353=1` for `npm test` and `npm run test:e2e -- tests/e2e/provider-limits.spec.ts` to regenerate the [stream evidence](images/c003-5-3-stream-evidence.json) and [settings screenshot](images/c003-5-3-provider-limits.png). The evidence uses virtual elapsed time and local HTTP.

## C003.6 verification

Group contract, movement, clipboard remapping and snapshot summaries have unit coverage in [group-frames.test.ts](../tests/unit/group-frames.test.ts). The department integration test compares real fixture request bodies with and without frames. Production Chrome tests exercise group editing, cross-workflow paste, runtime states and the dock. Run `npm run check`, `npm run build` and `npm run test:e2e` with local listener permission.

## C003.7 verification

Run `npm run build` before `npm run test:e2e`. Monitor coverage includes mode persistence and scoped stopping, fixture streaming, result inspection and Genesis completion. The integration test checks eight requests, explicit context and portable roundtrip. Capture evidence with `CAPTURE_C0037=1 npm run test:e2e -- tests/e2e/genesis-monitor.spec.ts`. Fixture responses are synthetic.

## C003.8 evidence

Run `npm run check`, `npm run build` and `npm run test:e2e` with Node 24. To refresh the interactive screenshots, run `CAPTURE_C0038=1 npm run test:e2e -- tests/e2e/interactive-workspace.spec.ts`. Tests use isolated loopback fixtures. Live-model and physical trackpad checks are manual and require owner participation.

## C003.9 verification

Run the standard clean install, check, build and browser suite on Node 24. The [Temperature Bench browser test](../tests/e2e/temperature-bench.spec.ts) covers editing, exposure, execution and comparison. Set CAPTURE_C0039=1 for its screenshots. The [integration test](../tests/integration/circuit.test.ts) captures request evidence with the same variable. All calls use loopback fixtures.

## C003.10 checks

Structured validation, routing, graph boundaries, budgets and iteration recovery are covered by unit and integration tests. The Brain Gym v2 browser test checks genuine retries, historical inspection and exhaustion. Set CAPTURE_C00310=1 for sanitized fixture evidence and screenshots. Run the full standard gates after building.

## C003.10.1 verification

[Unit tests](../tests/unit/adaptive-interaction.test.ts) cover specification and action validation and deterministic state updates. [Integration tests](../tests/integration/adaptive-interaction.test.ts) cover fixture-driven tutoring, restart, independent counters, termination, limits and interview state. [Production browser tests](../tests/e2e/adaptive-interaction.spec.ts) cover the shared dock and presentation. Set `CAPTURE_C003101=1` for screenshots and fixture traces. No live model is used.
