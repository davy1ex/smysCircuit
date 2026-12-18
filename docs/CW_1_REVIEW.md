# Chat Workspace CW.1 review

Owner acceptance pending. Baseline `daa0993`. The [specification](CHAT_WORKSPACE_SPEC.md) records the owner priorities and open questions. CW.2–6 remain outside this slice.

## Repository audit

Ready means the existing mechanism meets the stated requirement. Partial means an adjacent mechanism exists with a remaining product gap. Missing means no implemented capability was found. References below point to implementation and regression evidence.

| Requirement | Status | Evidence and remaining gap |
| --- | --- | --- |
| Ordinary chat, Markdown, code, streaming | Ready in CW.1 | [Conversation view](../apps/web/src/entities/conversation/index.tsx), [composer](../apps/web/src/features/node-focus/daily-chat-composer.tsx), [browser test](../tests/e2e/chat-workspace.spec.ts) |
| Stop, immediate feedback and follow-up | Ready in CW.1 | [Engine](../apps/server/src/modules/execution/application/engine.ts), [continuation](../apps/server/src/modules/execution/application/conversation-continuation.ts), [continuation test](../tests/integration/chat-workspace.test.ts). Stop cancels the run. Follow-up starts a new bounded run with committed state. |
| Late chunks and later requests | Ready | The engine checks abort and attempt/run status before accepting deltas and before committing. The [Stop test](../tests/integration/inference-metrics-acceptance.test.ts) tests late server output, terminal events and partial metrics. [CW.1 test](../tests/integration/chat-workspace.test.ts) checks the next actual request and SQLite restart. |
| Durable messages and history | Ready for bounded chat | [Conversation components](../packages/components/src/conversation.ts) commit attributed events as artifacts; [engine](../apps/server/src/modules/execution/application/engine.ts) persists runs and snapshots. Browser and restart tests cover reopening. No independent chat database. |
| History search and semantic retrieval | Missing | Workflow and Knowledge libraries offer resource browsing, not conversation retrieval. |
| Context selection and provenance | Partial | Explicit [projection](../packages/components/src/conversation.ts) and typed wires select history; [Context Usage](CONTEXT_USAGE.md) exposes sources and estimates. Per-message selection, exclusions and editable transfer remain open. |
| Token budget and metrics | Partial | [C007.2.1](C007_2_1_REVIEW.md) records observed usage, estimates and configured window separately. Provider tokenization and window availability vary. No automatic compression. |
| Branch from a message, return reviewed results | Missing | CW.1 continuation preserves a session prefix, but offers no branch selection or merge interface. |
| Agreed Markdown artifacts and version history | Partial | [Knowledge](PERSONAL_KNOWLEDGE.md) supports editable local documents and revision checks. Chat agreement, inter-chat artifact references and version archives remain missing. |
| Partial response deletion and derived-data exclusion | Missing | Stop excludes uncommitted output. Editing or deleting committed messages, summaries and indexes needs separate semantics. |
| Personal contexts and writing profiles | Partial | [Knowledge resources](../packages/contracts/src/knowledge.ts) and explicit source nodes exist. Per-chat independent selection and style controls remain open. |
| Local files and projects | Partial | [Knowledge guide](PERSONAL_KNOWLEDGE.md) describes explicit bounded text imports and privacy. No directory traversal, Obsidian live access or project search. Writes require separate authorization. |
| Provider and model settings | Ready | [Models guide](MODELS_PROVIDERS.md), [inference configuration](INFERENCE_CONFIGURATION.md). Existing settings and workflow bindings apply. Per-turn switching rules remain open. |
| Web search with platform and date filters | Missing | C008.1 is planned for early integration. Natural-language overrides, query trace, visited sources and citations require a separately authorized connector. |
| Research, Reddit and YouTube transcripts | Missing | C008 research and C009 tools are planned. Access and budgets require design. |
| Own notes and project search, freshness | Missing | Local resource revisions exist. Cross-resource retrieval, supersession, deletion from indexes and permission revocation remain open. |
| Voice transcription and playback | Missing, deferred | Low priority, excluded from first-release acceptance. |
| Ephemeral chat and attachment handling | Missing | Retention and attachment rules remain open. |
| Script development and review | Partial | Ordinary discussion and local editable documents are available. Agreement and versioned artifact transfer remain proposed. |
| Weekly evaluation | Missing | Owner review can record friction and reasons for returning to another chat. No success threshold is agreed. |

## CW.1 behavior

Open Chat Reconstructed, then Conversation. The composer is immediately available. Sending starts a bounded run when needed and submits the existing durable human interaction. Further messages use that interaction. Stop cancels the active run. A subsequent send creates a new run seeded from the last committed conversation state. A retry removes the unanswered final human event from the seed before resubmitting it. Old attempts and metrics remain unchanged. The seed is stored in the new execution snapshot, never in the editable or exported workflow.

Continuation is restricted to the reviewed conventional chat topology, the same workflow and terminal sessions, with pins disabled. Private state is rejected. Custom graphs retain their existing workflow controls. Each run remains bounded by the existing loop, call, time and artifact limits. A full history at the existing limits needs a future context-selection design.

## Manual acceptance

1. Configure a trusted local fixture provider in Models. Open Chat Reconstructed and Conversation.
2. Send a message and observe streaming. Stop during a second response.
3. Send a correction. Inspect the new provider request in Node Focus and verify the stopped partial text is absent.
4. Restart the application with the same data directory. Reopen Conversation and continue.
5. Make the fixture return an error. Restore it and choose Retry last message. Verify the prompt appears once in the next request.
6. Use Back to graph and inspect Results and Context Usage. Open Models from the chat toolbar.

The production browser test uses loopback fixture responses. Local captures are in `.data/cw1/` when `CAPTURE_CW1=1`. No live inference was authorized. See [Status](STATUS.md) for actual verification results.

## Verification

Node 24.24.0

- `npm run check` passed lint, typecheck and 158 deterministic tests.
- `npm run build` passed with the existing Vite chunk-size warning.
- `CAPTURE_CW1=1 npm run test:e2e -- tests/e2e/chat-workspace.spec.ts --workers=1` passed against a production server and loopback fixture. The test stops and restarts the server with the same SQLite directory.
- The focused conversation regression passed CW.1, conversation polish and private conversation states. The programmable conversation test initially waited for a control absent in autonomous sessions. Its corrected focused rerun passed.
- The integration test attempts a late server send after cancellation, compares persisted attempts after restart, checks the next request and verifies retry sends the failed message once.

The browser fixture received five requests in the stop, correction, failure and retry scenario. The stopped partial response was absent from the correction. The local request trace and six captures are in `.data/cw1/`. The trace contains fictional fixture data. Captures remain local development evidence.

A clean staged checkpoint passed `npm ci --offline`, `npm run check` with 156 tests, `npm run build` and the CW.1 production browser test. The working tree includes parallel changes, accounting for the two additional tests. npm warned about esbuild and fsevents install scripts.

Live provider compatibility and independent owner acceptance remain unverified. The full browser suite was not rerun for this slice. No external inference, push or release was performed.
