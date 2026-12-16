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
