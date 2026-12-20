# Conversation architecture and navigation audit

Read-only application review. No migration, rename, external inference or publication was performed. The working tree already contained unrelated changes.

## Graph and execution

The actual template is [21-chat-reconstructed.json](../examples/workflows/21-chat-reconstructed.json). All nodes below are version 1.0.0. Values flow through committed artifacts in a run; the database stores attempts in the run body and artifacts in `artifacts`. Node configuration belongs to the graph revision or its execution snapshot.

| Node / type | Inputs → outputs | State |
|---|---|---|
| Initial conversation / core.structured-value | config → value | Initial participants and events; the chat service substitutes the seed in the run snapshot. |
| Message controls / core.structured-value | config → value | Interaction specification from the graph. |
| Conversation state / core.loop-state | initial → state, index, indexText | Initial or carried loop state, scoped to the run and iteration. |
| Human message / core.adaptive-interaction (Human Interlock family) | spec, state → result | Reads the specification and state; durable pending action and continuation in `interactions`. Send resumes once. End takes the termination path. |
| Receive human message / core.conversation-append | state, action → state, ended | Validates recipients and appends the human event, referencing the committed action artifact. |
| Assistant history / core.conversation-project | state → active, skip, input, memory | Selects events addressed to or authored by the assistant. Current message becomes input, previous included events become role messages. No database lookup. |
| Assistant / core.llm | input, memory → response | Explicit system instructions and provider binding; one provider call for an addressed turn. Response and request evidence belong to the run. |
| Commit Assistant / core.conversation-append | active state, response → state, ended | Appends the completed response with its source artifact and attempt ID. |
| Continue Assistant / core.merge-structured | first or second → result | Passes skipped or appended state onward. |
| Conversation Viewer / core.conversation-viewer | state → state | Pass-through and presentation of committed state. Its output feeds the bounded loop. No inference or separate chat store. |

Flow

```text
Initial → Loop State → Human message → Receive → Assistant history
                 └──────────→ Receive              ├─ input, memory → Assistant
                                                   ├─ active → Commit ← response
                                                   └─ skip → Merge ← Commit
                                                              ↓
                                                            Viewer → loop feedback
```

See [component implementation](../packages/components/src/conversation.ts), [loop](../packages/components/src/loop.ts), [LLM](../packages/components/src/index.ts) and [request construction](../packages/contracts/src/request.ts). The template has a finite loop and the chat workspace continues with new runs using recorded state.

## Storage and action semantics

| Entity | Storage and relationship |
|---|---|
| Pipeline and version | `workflows(id, revision, definition)`; `workflow_versions(workflow_id, revision, definition)` stores saved revisions. |
| Conversation | `conversations(id, workflow_id, revision, name, seed, private_state, parent, origins, viewport, lifecycle)` pins a version. Local provider choices live in `conversation_bindings`. |
| Run and invocation | `runs(id, workflow_id, status, snapshot, body)`, `conversation_runs(run_id, conversation_id)`; attempts identify model invocations. `events(run_id,seq)` and `artifacts(id,run_id,node_id,port,body)` hold execution evidence. |
| Message | An event inside seed or committed structured artifacts, with ID, sequence, sender, recipients and source. No independent messages table. |
| Branch | A new conversation with parent chat/run/event reference in JSON and a **copied prefix** with new event IDs and origin links. The graph is shared. Later parent changes do not flow into the branch. |
| Side Chat | The same branch creation path, opened in the right panel. Passage subject is optional metadata. Closing the panel retains the conversation. |
| Return | `conversation_returns` stores reviewed text and source references anchored to the parent run. The next parent turn includes the approved text. |
| Context transfer | Selected fragments or a reviewed summary are copied into a new seed with origins. References retain provenance; copied text survives source deletion. |
| Knowledge | `human_profiles` and `knowledge_files` are independent revisioned resources. Explicit Context sources resolve into the run snapshot. No automatic extraction or retrieval. |

Schema: [store](../apps/server/src/shared/store.ts), [conversation migration](../apps/server/src/shared/conversation-migration.ts), [workspace migration](../apps/server/src/shared/workspace-migration.ts). Logic: [repository](../apps/server/src/modules/chat-workspace/repository.ts), [chat service](../apps/server/src/modules/chat-workspace/service.ts), [continuation](../apps/server/src/modules/execution/application/conversation-continuation.ts).

API: `GET /api/workspace/navigation`, `GET/POST /api/chats`, `GET /api/chats/:id/workspace`, `GET .../material?runId=...`, `POST .../create`, `POST .../return`, `PATCH /api/chats/:id`, `GET .../deletion`, `DELETE /api/chats/:id`. Execution uses `POST /api/workflows/:id/plan`, `POST .../runs`, and the run interaction endpoint. Routes are in [server.ts](../apps/server/src/app/server.ts).

Deleting one message has no dedicated UI/API. Edit or regenerate creates a new continuation from a prefix; exclusion changes the next request while retaining history. Deleting a conversation previews and deletes its descendant tree and run evidence, with tombstones for IDs. A copied transfer outside that tree remains readable. Active runs and pinned evidence can block deletion. See [lifecycle](../apps/server/src/modules/chat-workspace/lifecycle.ts).

## Observed A → B → C

An isolated SQLite run used a loopback fixture and the real template. IDs below are actual, abbreviated for reading.

| Action | Conversation / run | Visible surface and request |
|---|---|---|
| Create A, send | `030ddfd8` / `b1d7e88e` | Viewer A; system + A question. |
| Branch at A response | `2669f9f1`, parent A, event `event-93fb5304…` | Viewer B titled “Branch at message 2 · A”; A prefix copied. |
| Send in B, branch | `1655696a`, parent B, event `event-fccf2c30…` | Viewer C titled “Branch at message 4 · Branch at message 2 · A”. B run `96faad64`; request includes A question/reply and B question. |
| Send in C | run `d9c80c45` | Request includes A and B pairs plus C question. No later parent messages. |
| Return to A | run `9b47d851` | Review B result, confirm, open A; request contains A pair, approved B text and new question. B's full discussion stays separate. |
| Reopen B and C / restart | same IDs and parent links | SQLite reopen returned C's six events and navigation links. Browser regression verifies branch, reviewed return and restart; the nested sequence was checked via API, not a full visual walkthrough. |

The current platform library already renders a collapsible tree and search in [workspace navigation](../apps/web/src/features/workspace-navigation/index.tsx). The [viewer surface](../apps/web/src/features/node-focus/index.tsx) separately shows the parent banner and creates names from the parent name. The tested implementation uses repeated “Branch at message … ·” prefixes. The reported “· Branch” suffix was not reproduced in this template.

## Proposed integration

Keep the platform rail, canvas, Run/Stop and generic workflows. Add a collapsible conversation navigator within the pipeline workspace, beside the canvas. Show the selected conversation prominently, independent roots and nested branches, search with ancestor expansion, and New conversation. Keep Side Chat on the right. Move origin details and Open parent into the conversation menu. Use neutral editable names for new branches and display branch relationships separately. Preserve existing stored names until explicitly renamed.

Reuse `/workspace/navigation` and `conversations.workflowId` for ownership, `parentId` for nesting and conversation ID for selection. A workflow can have many conversations and a custom graph can have many viewers. A viewer is a presentation node and cannot establish conversation ownership. The current chat API recognizes only the exact conventional topology through [isConventionalChat](../packages/contracts/src/conventional-chat.ts). For other graphs, retain generic viewers and avoid inventing conversations. Supporting multiple independent conversation streams in one graph would need an explicit stream identity and association contract, separately reviewed.

## Defects and options

- **Recursive names** — creation concatenates the source name in `service.ts`. Generate short neutral names and expose rename.
- **Unclear current identity** — the viewer banner emphasizes parent; the tree is in the platform library. Keep current selection visible in the pipeline navigator and move origin to its menu.
- **Stale parent label** — the parent name is copied into branch metadata at creation. Resolve the current display name by ID, retaining the stored name as a fallback for deleted sources.
- **Archived parents** — the current tree filters lifecycle before nesting, so an active child can appear as a root. Show a parent placeholder or explicitly label the missing ancestor.
- **Destructive subtree deletion** — current behavior deletes descendants. Retain the preview and make the scope prominent; consider an explicit keep-children policy only after defining reparenting semantics.
- **Topology coupling** — chat history extraction uses fixed node IDs in `recorded`. Keep conventional support explicit; use declared stream associations if generalizing.

## Memory decision

Conversation history is the committed event sequence. Request context is the selected message projection plus explicitly connected Context documents and system instructions. Durable knowledge is the separately managed profile/file store. The existing `core.memory` supplies explicitly authored messages, while Conversation Projection supplies routed history and Knowledge nodes supply selected documents. No new Memory Node is required for this navigation problem. Minimal change is presentation and naming; automatic long-term recall would be a separate capability.

## Verification

Node 24.24.0: isolated API scenario A → B → C, return, SQLite reopen and deletion passed with a loopback fixture. The deletion preview listed all three and four runs; deleting A removed all three. `npm run build` passed with the existing large-chunk warning. `npm run test:e2e -- tests/e2e/chat-branching.spec.ts --workers=1` passed (1 test). No external inference was used. No visual reference attachment was available in the supplied conversation, so the proposed layout follows the textual reference requirements.
