# Conversation preparation

## Scope

Pipeline-first stage 3 extracts the server preparation boundary. Stage 3 was accepted by the owner after diff review. The [stage 2 contracts](PIPELINE_FIRST_CONTRACTS.md) describe the proposed later policy work.

## Operation

Open a saved pipeline and use Run for ordinary graph execution. In a supported Conversation, send a message through the existing composer. Review any required transfer or research authorization before starting. Neither opening a view nor planning a run calls a provider.

The [server adapter](../apps/server/src/modules/execution/application/conversation-preparation.ts) applies continuation reconstruction first, then the [workspace service](../apps/server/src/modules/chat-workspace/service.ts) checks document pins and prepares the conversation seed. The [composition root](../apps/server/src/app/server.ts) supplies the conversation binding resolver. The [Engine](../apps/server/src/modules/execution/application/engine.ts) validates the prepared graph and computes the plan through the existing path. Ordinary graphs do not require the adapter.

## Extension and limits

Keep conversation transformations in the adapter or its existing services. Preserve preparation order, provider precedence and explicit Knowledge selection. Resolve again at start so changed bindings and detached pins invalidate earlier plans. Do not mutate the saved definition. The executor retains authorization, hashing, snapshot storage, sequential scheduling and human continuation. Stage 4 moved admission and loop limits into [server run policy](RUN_POLICY.md). Stage 5 isolates browser-safe graph recognition and transformations. No API, SQLite or graph format changes are introduced.

## Verification

The [binding characterization test](../tests/integration/conversation-preparation.test.ts) checks plan stability, changed binding rejection and the waiting snapshot. Existing [research](../tests/integration/research.test.ts), [model research](../tests/integration/model-research.test.ts), [Markdown](../tests/integration/markdown-artifacts.test.ts), [branching](../tests/integration/chat-branching.test.ts), [conversation separation](../tests/integration/conversation-separation.test.ts) and [interlock restart](../tests/integration/interlock-restart.test.ts) tests cover the remaining paths with local fixtures.

For manual review, run an ordinary example, open a supported conversation and send a turn with search disabled. Continue from the completed turn, inspect the earlier run graph, then branch or edit a message. Check that the saved graph and earlier snapshots remain unchanged. Review a pinned document selection and detach it before launching a previously planned turn. Verify rejection. Use local fixtures for any model or search checks unless the owner separately authorizes live services.

Automated results are in [Status](STATUS.md). Full browser regression and manual owner acceptance remain open. Stage 6 requires separate approval.

## Conversation graph module

Import graph-specific operations from `@circuits/contracts/conversation-graph`. The existing `@circuits/contracts` exports and the `conventional-chat.ts` compatibility entry remain available. The [module entry](../packages/contracts/src/conversation-graph.ts) exposes these operations.

- [Topology recognition](../packages/contracts/src/chat-topology.ts) checks the conventional graph and connected research branch. Branch IDs may vary within the existing rules.
- [Model research graph](../packages/contracts/src/chat-model-graph.ts) builds and recognizes the portable model research topology and produces its per-turn off path.
- [Search graph](../packages/contracts/src/chat-search-graph.ts) preserves the historical temporary search transformation and its checked reverse.
- [Knowledge graph](../packages/contracts/src/chat-knowledge-graph.ts) adds explicitly selected sources to a cloned graph.
- [Snapshot reader](../packages/contracts/src/chat-snapshots.ts) checks and removes recorded temporary additions. [Research upgrade](../packages/contracts/src/chat-research-upgrade.ts) creates an explicit copy.

Keep recognition and these transforms in the Conversation boundary. Generic graph validation and execution do not require recognition. Preserve IDs, edge order, loop settings and historical comparison rules. The reader does not migrate stored data or authorize a new action. Unrecognized graphs remain available in the ordinary editor.

[Characterization tests](../tests/unit/conversation-graph-contract.test.ts) cover facade identity, renamed branches, changed edges, extra nodes, historical search and Knowledge, and input immutability. Existing integration tests cover planning, consent, waiting and restart. For manual review, open the plain, search and model research examples, inspect their Conversation availability, and edit a research wire in a copy. Check that the unsupported copy remains editable. Use local fixtures for execution unless the owner approves live inference.

## View actions and the editor

Stage 6 separates [Conversation actions](../apps/web/src/features/node-focus/conversation-actions.ts) and [Conversation Focus](../apps/web/src/features/node-focus/conversation-focus.tsx) from generic [Node Focus](../apps/web/src/features/node-focus/index.tsx). The View owns its selection, context preferences, navigation and edit presentation. Context preferences are stored locally per chat, while unsent message drafts remain in the Bench human draft provider. The workspace owns open documents and chat navigation. The Bench owns the editable graph, persistence, selected run history, per-node conversation session selection, execution subscription and the shared human action handler.

Conversation actions prepare the existing run scope, stop a previous turn when needed, wait for the durable interaction and submit through the shared handler. Model selection saves the local binding through the existing persistence hook. The shared Bench start path still flushes edits, plans, requests consent and starts the run. Opening or closing a view only changes presentation. Ordinary graphs retain canvas Run, Stop, Inspector and Results without a Conversation view. The canvas Run and keyboard shortcut call the same start path. Conversation Send passes the selected session and explicit context to the action adapter, which uses that start path and submits the message to the pending Human Interlock. Stop uses the shared cancellation handler. Selecting history, opening Focus and returning to the graph do not start execution. Branching creates a conversation through the existing API. Context transfer retains its explicit review path.

For manual review, open an ordinary Human Interlock example and run it from the canvas. Resolve or stop the pending action. Open a supported chat, enter a draft, close and reopen the view, send the draft, then stop a streaming reply and inspect an earlier session. Cancel research or private-transfer consent and verify the draft remains and no run starts. Use local fixtures for execution checks unless the owner approves live inference or search.

The [focused browser test](../tests/e2e/pipeline-view-actions.spec.ts) covers canvas execution, inert opening, draft recovery, consent cancellation and a planning failure. [Stop](../tests/e2e/chat-stop-reasoning.spec.ts), [history and branching](../tests/e2e/chat-branching.spec.ts), and [human states](../tests/e2e/conversation-states.spec.ts) provide additional coverage. Stage 7 requires separate owner approval.

PF-006.2 restores the responsive Conversation composer layout. Context sits beside the input when the composer container is wider than 620 pixels and wraps below it in narrower containers, including side chat. The controls retain the same context and execution handlers. [Workspace acceptance](PLATFORM_WORKSPACE_UX.md#manual-acceptance) and the [browser checks](../tests/e2e/conversation-viewer-ux.spec.ts) cover both layouts.

Stage 7 consolidates [explicit source selection](SOURCE_SELECTION.md). The preparation adapter applies selections to a cloned snapshot and the existing registry resolves the sources.

The [final review](PIPELINE_FIRST_FINAL_REVIEW.md) records the compatibility and lifecycle evidence across stages 3–7.
