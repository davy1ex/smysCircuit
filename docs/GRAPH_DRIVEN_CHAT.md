# Graph-driven chat workspace

## Execution audit

The original Chat Reconstructed workflow contains conversation projection, inference,
append and viewer nodes. It does not contain Web Search or Inspect Sources.

| Step | File and function |
|---|---|
| Send | `apps/web/src/features/node-focus/daily-chat-composer.tsx`, `submit` and `deliver` |
| Start and submit | `apps/web/src/pages/workbench/editor.tsx`, `sendConversation` starts a chat turn and submits the durable human action |
| Previous hidden research | `apps/server/src/modules/execution/application/conversation-continuation.ts`, `prepareConversationContinuation` formerly called `withChatSearch` in `packages/contracts/src/conventional-chat.ts` |
| Context | `packages/components/src/conversation.ts`, `conversationProject` produces input and explicit memory; `inspectSources` in `packages/components/src/research.ts` produces attributed context |
| Model | `llmComponent.execute` in `packages/components/src/index.ts` calls the inference service; `Engine` in `apps/server/src/modules/execution/application/engine.ts` resolves connected artifacts and calls the provider gateway |
| Persistence | `conversationAppend` commits the response into conversation state; the engine records node outputs and run evidence in SQLite. `ChatWorkspaceService.recorded` reads committed state |
| Display | `ConversationView` and `conversationProjection` in `apps/web/src/entities/conversation/` project recorded state and stream events. The viewer opens actions, documents and source evidence without scheduling inference |

The earlier chat option added nodes and edges to the execution snapshot. They
were absent from the editable graph. Historical snapshots remain readable through
`baseChatSnapshot` and `withoutChatSearch`. No saved workflow or conversation is
automatically migrated to the new example.

## Build and use

Open **Templates → Chat with Search** and choose **Use template**. Configure a
trusted model and search provider. The portable example is
`examples/workflows/32-chat-with-search.json`. Inspect the graph before opening
Conversation.

The Boolean source controls two routes. The query route sends the projected
message to Web Search and then Inspect Sources when enabled. The context route
supplies an empty context on the other path. The context merge selects the one
active input for LLM Inference. The original conversation input and memory wires
remain connected to the model. The Boolean and empty context are outside the
conversation loop. The search and inspection nodes belong to the loop.

Web research in the composer selects the Boolean value for this turn's execution
snapshot. Search settings set the existing search and inspection node
configuration. The saved graph keeps its own values. The plan requires explicit
authorization for the selected network path. A known Boolean route can be
excluded from the network plan when inactive. Unknown conditions remain subject
to authorization.

To build the same path manually, start with Chat with Memory and add Boolean,
Conditional Route · text, Web Search, Inspect Sources, Context with no documents,
Conditional Route · context-branch and Branch Merge · context-branch. Connect
the projection input to the text route and its true output to search query.
Connect search results to inspection. Connect the Boolean to both route
conditions, empty Context to the context route, its false output to the merge's
second input and inspection context to the first input. Connect the merge result
to model context. Add the query route, search, inspection and merge to the
conversation loop. Keep the Boolean, empty Context and context route outside
the loop. Keep the original model input and memory connections.

The chat capability check verifies component types, versions, connections and
loop membership. Branch node IDs and labels can change. Removing the entire
research branch restores the original chat topology and hides Web research.
Incomplete branches remain ordinary editable workflows until repaired. Save a
copy before experimenting. Existing Chat with Memory conversations continue
without search. Explicitly create a new conversation on the new graph to use
the example.

For a non-chat search use **Web Research** or
`examples/workflows/31-web-research.json`. Run with a configured provider and
inspect the recorded Inspect Sources output. Search and page access retain the
existing authorization and public-page limits.

## Workspace controls

The conversation keeps the message list, composer, Send or Stop, model selector
and context indicator visible. **Conversations** opens the tree. **Artifacts**
opens the document panel beside the conversation. The conversation actions
menu contains Rename, Transfer context, the artifact library and model settings.
Message actions offer Side Chat where available. **Research** beside an answer
opens recorded sources. Search settings expose provider, domain, dates and
limits. Configure search before sending if the selected provider is missing.

## Manual acceptance

1. Run Web Research with a configured provider and inspect its source node.
2. Open Chat with Search, inspect its search wires, and send with research enabled.
   Authorize the displayed plan, observe execution, then open Research beside the
   answer. Check the source text and failed-read labels.
3. Save a copy, remove the research group and its nodes, and remove their loop
   memberships if needed. Send a normal message. The search control should be
   absent and no search request should run.
4. Open an artifact beside the conversation. Open Conversations and use a
   message's Discuss alongside action. Check keyboard navigation and Stop.
5. Repeat at 1280×800 and 1920×1080. Check the canvas, composer and panels.

## Verification and limits

Run `npm run check` and `npm run build` on Node 24. Run
`CAPTURE_GRAPH_WORKSPACE=1 npm run test:e2e -- tests/e2e/graph-workspace-correction.spec.ts --workers=1`
for local full-screen captures and a recording in ignored
`.data/graph-workspace/`. The browser test uses local search and model fixtures.
The copy in the automated test removes the branch before saving through the API.
The integration test also runs the ordinary graph and both chat routes.

Live search and live inference require separate owner authorization for coding
agents. No live search or inference is included in this verification. Source
citations remain model-generated and can be incomplete. Search controls support
the documented explicit branch shape; other graph arrangements remain usable
through the ordinary graph executor.

## Local verification

Node 24.24.0 on macOS. An isolated `npm ci --offline` installed 327 packages
and reported zero vulnerabilities, with install-script warnings for esbuild and
fsevents. `npm run check` passed lint, type checking and 181 tests.
`npm run build` passed with the existing Vite chunk-size warning.

Nine focused production browser scenarios passed, including search setup,
conversation branching, transfer, document editing and the desktop workspace.
The capture scenario also runs the ordinary Web Research graph and checks
the copied chat without search. The initial browser run encountered a narrow
side-chat toolbar overlap. The toolbar now wraps during renaming. One run also
encountered a dependency replacement while tests were running and was repeated
successfully. Additional Operator Dock tests initially referenced removed workflow tabs.
The tests now navigate through the pipeline library, and all seven passed on rerun.
The remaining extra browser scenarios passed.

No live search or model inference was performed. Physical trackpad behavior
and owner acceptance remain open.
