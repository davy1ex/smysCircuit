# Decision register

Product direction grounded in owner discussion; implementation choices below are proposed defaults, not approved by implication. Change via dated ADR when needed.

| ID | Decision | Status / rationale |
|---|---|---|
| D001 | New repository, no idea-board domain migration | Owner requested; retain prior project as technical reference. |
| D002 | Observable graph, explicit context, output sinks and editable human profile | Owner direction. |
| D003 | Source extension contract and community nodes from start | Owner direction; manual registration first is proposed. |
| D004 | TypeScript/React Flow/Fastify/SQLite; FSD | Proposed reuse of prior stack/patterns. |
| D005 | Sequential DAG, one active run, bounded calls | Proposed to avoid prior async races; nonlinear graph not parallel runtime. |
| D006 | Node-only vs ancestor vs replay modes, immutable artifacts | Proposed explicit semantics. |
| D007 | Separate local profile alias and wire model ref; encrypted secrets | Proposed privacy-preserving design. |
| D008 | No automatic profile injection, explicit cloud consent | Proposed interpretation of user-owned context. |
| D009 | Human gate durable, no network held | Proposed; holds logical active slot in v1. |
| D010 | Python, IF, Repeat, web search, tools, Telegram later | Proposed scope choice; owner has expressed interest, not rejection. |
| D011 | SMYS Circuits / MIT | Name and MIT license approved for original code. See [LICENSE](../LICENSE). |
| D012 | C001–C005 and three demo cases | Proposed delivery sequence, not a 24h guarantee. |
| D013 | Generic renderer + optional reviewed custom renderer | Proposed extensibility tradeoff. |
| D014 | Explicit wire enable flag; typed ports; no numeric key modes | Proposed simplification of wire interaction; keyboard mapping open. |

| D015 | Dark neon instrument-bench default theme | Owner visual direction; exact palette and token mapping proposed, subject to manual review. |

Open decisions: actual provider(s)/live budget; profile storage path and file root UX; final keyboard mapping; retention defaults; exact prompt editing experience; whether to prioritize extra role presets vs optional Python/search after core. The project name and MIT license are approved. Resolve when material to active slice, not all before bootstrapping.

## D016 — Structured bounded feedback

C003.10 retains the registry executor and DAG validation. Disjoint loop scopes are collapsed for outer scheduling, with explicit state and Boolean references. Routing commits only the selected branch. Iteration IDs and durable human actions share the existing run repository. The limits and compatibility rules are specified in [Conditional execution](CONDITIONAL_EXECUTION.md).


## Current implementation decisions

These entries describe observed contracts. Where an original decision rationale is unavailable, the rationale is marked as inferred.

| ID | Decision | Evidence and consequence |
|---|---|---|
| D017 | Separate conversation identity from workflow revisions | [Separation](WORKFLOW_CONVERSATION_SEPARATION.md), [repository](../apps/server/src/modules/chat-workspace/repository.ts). Recorded rationale preserves independent histories without copying graphs. Existing chats pin revisions until explicitly adopted. |
| D018 | Keep chat research on registered graph paths | [Graph audit](GRAPH_DRIVEN_CHAT.md), [continuation](../apps/server/src/modules/execution/application/conversation-continuation.ts). Recorded rationale makes executed nodes visible and reusable. Supported chat controls still recognize specific topology. |
| D019 | Store approved Markdown versions and separate working files | [Document workspace](CW_3_DOCUMENT_WORKSPACE.md). Recorded rationale supports external editing with explicit import and conflict review. Files are never silently overwritten. |
| D020 | Bound research and authorize network access per plan | [Research](WEB_RESEARCH.md), [model-driven research](MODEL_DRIVEN_RESEARCH.md), [engine](../apps/server/src/modules/execution/application/engine.ts). Recorded rationale makes network scope and evidence reviewable. Upstream availability remains outside the application. |
| D021 | Use one sequential node executor with separate conversation concurrency | [Engine](../apps/server/src/modules/execution/application/engine.ts), [separation](WORKFLOW_CONVERSATION_SEPARATION.md). Independent conversations can overlap; ordinary workflow execution remains exclusive. Original broader rationale beyond the documented constraints is unknown. |
| D022 | Keep Knowledge selection explicit and private transfers plan-bound | [Knowledge](PERSONAL_KNOWLEDGE.md), [source nodes](../packages/components/src/knowledge.ts). The documented purpose is operator control of local data. Resources are resolved into snapshots and remain separate from chat history. |

Earlier D001–D016 entries retain their original proposed or approved status. The implementation establishes current behavior, but does not prove a separate owner decision for every detail.

## Pipeline-first stage 3 — 2026-12-21

The owner approved extraction of server-side conversation preparation with existing policy and storage preserved. The [adapter guide](CONVERSATION_PREPARATION.md) records the implemented boundary. Stage 4 admission and loop policy changes require separate approval.
