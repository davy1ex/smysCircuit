# C004.2 implementation plan

Compose Know Thyself from the existing registry, structured inference, bounded feedback and durable human interactions. Add a revision-bound profile snapshot source, deterministic draft and proposal transformations, a section review and an authorized profile application component. Keep profile writes in the knowledge repository with a transactional, idempotent approval receipt. The runtime verifies the direct review artifact and its accepted interaction before granting the write capability.

The interview carries an explicit draft, target revision, language, question and round count. The model receives this state and the latest response. A direct finish action bypasses inference. Existing profile data is selected explicitly and retains private sensitivity. A finite loop bounds all other interactions. Review is independent of model output.

Verify with isolated SQLite, deterministic provider requests, restart and conflict tests, browser tests, portable graph validation and documentation. No live inference, external uploads or later checkpoints are authorized. Existing profiles and workflows remain compatible.


## Checkpoint boundary

The implementation is recorded together in `b70fadc`. The source, proposal, review, scoped service and workspace form one verifiable vertical slice. Splitting the shared contracts and runtime authority across independent commits would temporarily leave incompatible components. Documentation and captured evidence form the second checkpoint.

## Acceptance evidence

| Check | Evidence |
|---|---|
| C004.2-01 | Empty and populated profile interviews, adaptive follow-ups, corrections and language in integration tests |
| C004.2-02 | Finite iteration and model-budget stops, repeated suspension and restart recovery |
| C004.2-03 | Selected edits, rejection, forged write denial, transactional receipt and revision conflict refresh |
| C004.2-04 | Private transfer denial and actual loopback request inspection |
| C004.2-05 | Browser creation, update, review, save, profile navigation and drag insertion |
| C004.2-06 | Portable graph validation and downstream Context reuse |

See [status](STATUS.md) for final commands and results. Owner acceptance remains separate from automated verification.
