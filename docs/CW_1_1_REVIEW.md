# CW.1.1 Chat Generation and Context Visibility

Owner acceptance is pending. This slice extends Chat Reconstructed's Conversation view. CW.2 and later remain unstarted.

## Data path and audit

| Area | Result | Evidence |
| --- | --- | --- |
| Final text and Stop | The provider adapter reads content deltas. The executor checks the abort signal and active attempt before accepting them. Stop cancels the run. Continuation seeds a new run from committed conversation state. | [Provider adapter](../apps/server/src/modules/providers/infrastructure/provider.ts), [engine](../apps/server/src/modules/execution/application/engine.ts), [continuation](../apps/server/src/modules/execution/application/conversation-continuation.ts), [late-output integration test](../tests/integration/chat-workspace.test.ts) |
| Reasoning and phase | Separate `reasoning_content` or `reasoning` deltas previously counted as progress and were discarded. They now pass through a bounded, transient in-memory channel and a named SSE event to Conversation. No phase is inferred from content. The UI shows waiting, generating, or a separately supplied reasoning stream. | [SSE endpoint](../apps/server/src/app/server.ts), [editor subscription](../apps/web/src/pages/workbench/editor.tsx), [Conversation view](../apps/web/src/entities/conversation/index.tsx) |
| Request context | The executor already measures the outgoing payload and stores per-attempt evidence. The composer now builds a non-executing estimate using the same message serializer, payload builder, generation resolution and measurement contract. Draft changes update it immediately. | [Composer preview](../apps/web/src/features/node-focus/chat-context.ts), [measurement contract](../packages/contracts/src/context-usage.ts), [composer](../apps/web/src/features/node-focus/daily-chat-composer.tsx) |
| Usage and sources | Complete provider input usage takes precedence for the last response. Partial or absent usage remains labeled. The configured window and output reserve determine remaining capacity when known. The expandable breakdown includes fragment sources and technical byte details. A changed model or limit uses the new preview. | [Context Usage view](../apps/web/src/entities/inference-metrics/context-usage.tsx), [C007.2.1 audit](C007_2_1_REVIEW.md) |
| Restart | Committed messages, attempts and measurements remain in SQLite. Transient reasoning is not persisted or sent as conversation history. | [Production browser test](../tests/e2e/chat-context-visibility.spec.ts), [continuation test](../tests/integration/chat-workspace.test.ts) |

Reasoning is available only when the provider supplies a separate streaming channel. The transient buffer is limited to 65,536 characters per active attempt and is replaced on a new run. Reloading after completion does not restore reasoning. The existing final-text stream and persisted metrics remain unchanged. No provider tokenizer or automatic window discovery is available. If the reserve is unknown, the displayed remainder is before generation. The preview excludes provider-specific framing.

## Manual acceptance

Build with Node 24 and run `npm start`. Configure a trusted local fixture in Models, bind it to Chat Reconstructed, and open Conversation. Type a draft and expand Context to inspect the estimate and sources. Send it, expand Reasoning if supplied, and observe final text in the timeline. Check the reported input and remaining capacity after completion. Stop another response and send a correction. Restart with the same data directory and continue. Repeat with no reasoning, no usage and no configured window. Restore a failing fixture and retry the unanswered message.

Run `CAPTURE_CW111=1 npm run test:e2e -- tests/e2e/chat-context-visibility.spec.ts --workers=1` after building for the production fixture check. Captures and actual fixture requests are written to ignored `.data/cw111/`. The [CW.1 browser test](../tests/e2e/chat-workspace.spec.ts) covers correction, provider failure and retry. Local captures are excluded from commits.

## Verification

Node 24.24.0. The isolated staged checkout passed `npm ci --offline`, `npm run check` with 156 tests, `npm run build`, and the two focused production browser tests. The working tree passed 158 tests with parallel changes present. npm reported unapproved esbuild and fsevents install scripts. Vite retained its large-chunk warning.

The browser fixture compares the draft estimate with the captured outgoing request and checks provider usage and reserve. The continuation integration test exercises late content and reasoning after Stop, verifies unchanged persisted attempts and inspects the next request. The browser test also checks an unknown window, missing usage and restart. No external inference was used. Full browser regression and owner acceptance remain pending.
