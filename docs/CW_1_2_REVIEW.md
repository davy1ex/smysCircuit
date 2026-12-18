# CW.1.2 Chat Workspace UX and Context Control

Owner acceptance is pending. Open **Chats**, then choose an existing chat or New chat. The conversation opens directly. Close chat returns to the list. Models opens the existing provider settings. A configured default provider or an existing workflow binding is required.

## Daily use

Write and send from the composer. Stop remains beside the draft during generation. A completed turn leaves the composer ready for the next message. Use a message menu to exclude or include it. Excluded messages remain visible. A stopped partial is excluded by default and can be explicitly included. Open Context to inspect the next request, select local Knowledge sources and see the previous provider usage. Private sources require explicit selection and existing external-transfer approval.

## Execution and isolation

Each chat send uses the existing executor and a single bounded conversation iteration. [The scope contract](../packages/contracts/src/index.ts) and [continuation](../apps/server/src/modules/execution/application/conversation-continuation.ts) validate the conventional topology and preserve committed history. The [executor](../apps/server/src/modules/execution/application/engine.ts) ends the turn at its loop boundary. Autonomous workflows retain their configured iteration, call and time limits. Each new turn has a fresh bounded run and one planned model call.

[Conversation Projection](../packages/components/src/conversation.ts) filters excluded events before constructing the explicit memory. There is no summary or retrieval layer in this chat topology. A stopped partial is added as an excluded event on continuation unless explicitly included. Exclusions do not remove text from local history or past execution evidence, and cannot remove references already written into another message. Context choices are stored locally and in the next run's snapshot.

Selected [Knowledge sources](PERSONAL_KNOWLEDGE.md) are resolved through the existing revision-aware resolver in the execution snapshot. They are never added to the editable or exported workflow. The [preview](../apps/web/src/features/node-focus/chat-context.ts) uses the C007.2.1 payload and measurement contracts, including the draft, selected history and documents. Provider usage describes the previous request. Window and reserve are configured values. Unknown limits and missing usage remain visible.

## Acceptance

Build with Node 24, start with `npm start`, and configure a trusted local provider as default. Open Chats, create a chat, send a message, exclude the response, and open Context. Select a local source and inspect the next request. Send another message, Stop during streaming, then send a correction. Close and reopen the chat, restart the application with the same data directory and continue. Check the provider request contains the selected source and correction and excludes the omitted response and stopped partial.

After building, run `CAPTURE_CW112=1 npm run test:e2e -- tests/e2e/chat-workspace-context-control.spec.ts --workers=1`. The test writes local screenshots and fictional request traces under ignored `.data/cw112/`. The [12-turn integration test](../tests/integration/chat-turns.test.ts) verifies continued chat beyond ten turns, context exclusion and reinclusion, and unchanged autonomous planning limits.

## Verification evidence

Node 24.24.0 clean offline installation and `npm run check` passed in the isolated checkpoint with 157 tests. The working tree passed 159 tests. `npm run build` passed with the existing Vite chunk-size warning. Three focused production Playwright scenarios passed with loopback fixtures, covering the daily chat, context visibility, provider failure and recovery. The context-control scenario also passed with an observed partial response, explicit inclusion and exclusion, exact preview-to-fixture comparison, and restart. No graph, Results or laboratory navigation is used by that scenario. Visual evidence stays local.

## Limits

History remains bounded by the conversation schema and the existing run evidence size limit. There is no automatic summarization, branch transfer or Markdown artifact agreement in this slice. Provider reasoning is transient and appears only when supplied. No live provider was called. CW.2 and CW.3 remain unstarted.
