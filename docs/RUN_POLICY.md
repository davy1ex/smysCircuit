# Server run policy

Pipeline-first stage 4 preserves the existing Run and Conversation behavior. Open an ordinary workflow and use Run, or send a turn in a supported Conversation. Both use the same sequential Engine. A waiting Human Interlock retains its admission slot until resolved or cancelled.

## Policy and extension

The [server policy](../apps/server/src/modules/execution/application/run-policy.ts) issues immutable policies and checks their identity before use. The default is exclusive admission. The [conversation adapter](../apps/server/src/modules/execution/application/conversation-preparation.ts) derives a keyed admission policy from the server-verified conversation identity and supplies a limit of one iteration for each loop. Other conversations can run independently. A second run for the same conversation and an ordinary run while any run is active are rejected.

Loop limits are validated against the graph maximum. Planning counts selected inference nodes at their effective bounds, including branches that may be inactive at runtime, then applies the existing model-call budget ceiling. Execution checks the condition first, then the effective iteration limit, then the configured model-budget boundary. The adapter retains the historical `chat_turn` reason when the condition is false at the one-iteration bound. The recorded maximum remains the graph maximum.

Policy is server-only and is never accepted in API requests. The existing scope, plan hash, authorization and snapshot formats remain unchanged. A waiting run reconstructs policy from its recorded scope and verified conversation link on restart. Legacy waiting chat runs without an identity retain exclusive admission. Active work is interrupted without replay. The adapter still owns conversation preparation and provider selection. Private transfer and web consent remain bound to the existing plan.

New policy issuers require server-side identity validation and an explicit security review. Do not expose keys or limits through scope fields. The policy does not enable parallel node execution or change graph topology.

## Verification

[Policy tests](../tests/unit/run-policy.test.ts) cover rejected unissued policies, invalid caps and admission. [Characterization](../tests/integration/run-policy-characterization.test.ts) covers scope rejection and call bounds. [Conversation separation](../tests/integration/conversation-separation.test.ts), [feedback](../tests/integration/feedback.test.ts), [research](../tests/integration/research.test.ts) and [interlock restart](../tests/integration/interlock-restart.test.ts) cover the existing lifecycle and consent paths using local fixtures.

For manual review, open [the reconstructed chat](../examples/workflows/21-chat-reconstructed.json) and an ordinary workflow. Start a conversation and leave its request waiting. Verify a second conversation can wait independently, while a second turn in the first conversation and an ordinary run are rejected. Cancel the waiting runs and confirm ordinary execution can start. Restart with a waiting request and resolve it once. Use a configured local provider only with owner approval for live inference. No provider is needed to inspect plans.

The [final review](PIPELINE_FIRST_FINAL_REVIEW.md) records the cross-boundary compatibility evidence.
