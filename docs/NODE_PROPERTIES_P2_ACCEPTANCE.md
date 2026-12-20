# Node properties P2 independent acceptance review

Reviewed `30325f9` in an isolated Git archive with Node 24.24.0. Existing workspace files and the Git index were preserved.

## Recommendation

Conditional acceptance. The core P2 scenarios pass. One result-selection defect remains and should be corrected before closing P2.

## Finding

When a pure component succeeds in one loop iteration and fails in the next without producing an output or provider request, the default result selection displays the earlier successful iteration. The failed iteration is available in the attempt selector and displays its error when selected manually.

`selectedNodeAttempt` in `apps/web/src/shared/result-history/index.ts` filters for outputs, partials, requests or interactions before choosing the last attempt. A failed pure attempt can have none of these. Results and Node Focus use this helper, and Operate also uses it for exposed controls.

Reproduced with a real local fixture run of Brain Gym v2. The evaluator schema was modified to allow a missing hint, and the fixture returned an incorrect assessment without that hint. Previous Hint succeeded in iteration 1 and failed with `Missing field hint` in iteration 2. Selecting Previous Hint in Results initially showed iteration 1 as committed. Selecting iteration 2 manually showed the failure.

Suggested correction: include failed and other relevant terminal attempts in the default selection policy, preserve explicit manual selection, and add a regression test covering this fixture. Check running, skipped, inactive and pinned attempts before changing the fallback policy.

## Verification

- Offline clean install and production build passed. Vite retained its large-chunk warning.
- `npm run check` passed lint, typecheck and 145 unit, integration and architecture tests.
- Production Playwright passed 15 focused P1/P2, operator and right-panel tests.
- The independent loop-failure scenario reproduced the defect. A follow-up check confirmed manual selection displays the error.
- The full browser suite was not rerun independently. The implementation report records 129 passed and one optional capture skipped.

Port 4399 was occupied by parallel work. The isolated browser harness and test origins were adjusted to loopback port 4502. No live inference or provider probes were performed. No screenshots were added to Git. Physical trackpad review remains pending. P3 was not started.
