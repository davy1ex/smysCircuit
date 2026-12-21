# Pipeline-first architecture audit

The [stage 2 contract design](PIPELINE_FIRST_CONTRACTS.md) refines the proposed boundaries and stages 3–8. The findings below retain their stage 1 evidence.

## Scope and evidence

Stage 1 of 8, 2026-12-21. Inspected clean baseline `865bf074b4e21a9babc610eb03161f749572ebed` on `main`. This stage adds characterization assertions and documentation only. Pipeline is the product term for the persisted workflow graph. The existing code and storage continue to use Workflow. No runtime, schema or UI behavior changes are proposed for this checkpoint.

**Evidence labels:** code inspection identifies implementation paths; automated tests establish behavior with controlled fixtures; browser checks exercise the production UI with local fixtures. Proposed boundaries and stages below require owner review. No live inference, external search or live provider probes were performed.

## Confirmed dependency map

```mermaid
flowchart TD
  Editor["Workbench / Node Focus"] --> API["Fastify routes"]
  ChatUI["Chat Workspace / composer"] --> Editor
  API --> Identity["Conversation repository / service"]
  API --> Engine["Existing sequential Engine"]
  Engine --> Continuation["Chat continuation preparation"]
  Engine --> ChatPrepare["Injected chat preparation / binding lookup"]
  ChatPrepare --> Identity
  Continuation --> Contracts["Shared contracts / topology recognition"]
  Engine --> Registry["Component registry"]
  Registry --> Search["Registered research components"]
  Registry --> Docs["Registered document components"]
  Engine --> Store["Run repository / SQLite"]
  Identity --> Store
  API --> Store
```

Arrows denote calls or dependencies, not separate schedulers. The [composition root](../apps/server/src/app/server.ts) constructs one Engine with chat callbacks and exposes both ordinary and conversation routes.

| Boundary | Confirmed behavior and evidence |
|---|---|
| Engine and chat | [Engine.prepare](../apps/server/src/modules/execution/application/engine.ts) directly calls `prepareConversationContinuation`, then injected `prepareChat`, and selects conversation bindings through `chatProvider` when a conversation ID exists. Planning counts one call per LLM in chat mode. `start` uses chat identity for concurrency and links runs; `execute` stops a bounded loop after a chat turn. These are execution semantics in the shared engine. Ordinary graph execution uses the same planner, registry dispatch, artifact validation, cancellation and continuation machinery. |
| Snapshot preparation | [prepareConversationContinuation](../apps/server/src/modules/execution/application/conversation-continuation.ts) validates chat-only scope, reconstructs history from the selected run, changes the initial state, manages exclusions, edits and partials, configures search, and can disable model research in a cloned workflow. It carries bounded research evidence from the selected prior run. [withChatKnowledge](../packages/contracts/src/conventional-chat.ts) adds source nodes and context wires to the clone. [ChatWorkspaceService.prepare](../apps/server/src/modules/chat-workspace/service.ts) checks document pins, incorporates reviewed returns and seeds initial state. These changes enter `Engine.start`'s cloned snapshot; the saved graph is unchanged. Historical reconstruction also supports older temporary search branches. |
| Fixed IDs and topology | [isPlainChat, chatResearchBranch, isConventionalChat, isModelResearchChat](../packages/contracts/src/conventional-chat.ts) recognize a reviewed base topology with fixed IDs such as `initial`, `viewer`, `model-assistant` and `conversation-loop`. The search branch accepts renamed branch IDs when types and wires match. Model research uses reserved research IDs. Continuation and service extract outputs using fixed node IDs, and `withChatKnowledge` wires to fixed model targets. These constraints govern chat affordances, not general graph validity. [index.ts](../packages/contracts/src/index.ts) combines generic workflow and run schemas with chat scope fields and re-exports chat contracts. |
| Registry and graph | [createRegistry](../packages/components/src/index.ts) registers conversation, research, Markdown, knowledge and other components. [Graph validation](../apps/server/src/modules/workflows/domain/graph.ts) validates ports and topology. [Conversation components](../packages/components/src/conversation.ts) append and project explicitly addressed state and display it. [Web Search / Inspect Sources](../packages/components/src/research.ts) use declared network services and typed inputs. [Markdown Artifact Version / Prepare Markdown Proposal](../packages/components/src/markdown-artifacts.ts) read an explicit revision or produce an inert proposal. The [engine](../apps/server/src/modules/execution/application/engine.ts) provides bounded web services, resolves declared resources and checks capability authorization. A normal graph needs no chat scope for these operations. |
| Identity and persistence | [ConversationRepository.graph/create/adopt](../apps/server/src/modules/chat-workspace/repository.ts) pins a conversation to a workflow revision and stores separate bindings, seed and provenance. [SqliteRunRepository.insert/get/snapshot](../apps/server/src/modules/execution/infrastructure/sqlite.ts) stores run body and snapshot and associates chat runs through `conversation_runs`. [Migration](../apps/server/src/shared/conversation-migration.ts) maintains `workflow_versions`, aliases and historical references. Artifacts have run, node and port identity; attempts and source metadata identify committed values. [MarkdownLibrary](../apps/server/src/modules/markdown-artifacts/library.ts) stores independent document revisions and explicit conversation pins. A document revision and a run artifact are distinct resources. |
| UI actions | [Bench.start](../apps/web/src/pages/workbench/editor.tsx) flushes edits, plans, obtains required transfer or research approval, then posts a run. Run bar, node actions and keyboard shortcuts call it. [Bench.sendConversation](../apps/web/src/pages/workbench/editor.tsx) starts a chat-scoped run and submits a human action once the existing interlock waits. It may cancel a preceding nonterminal turn. Provider selection changes a local binding. [ChatLibrary](../apps/web/src/features/chat-workspace/index.tsx) lists and creates chats and requests revision adoption. [NodeFocus](../apps/web/src/features/node-focus/index.tsx) recognizes the viewer, shares pending actions and calls `sendConversation`; [DailyChatComposer](../apps/web/src/features/node-focus/daily-chat-composer.tsx) gathers search and context options. Opening a view or inspecting evidence does not run inference. |
| Execution boundaries | [Engine.act](../apps/server/src/modules/execution/application/engine.ts) validates a pending action and resumes the frozen continuation. [SQLite resolve](../apps/server/src/modules/execution/infrastructure/sqlite.ts) updates only pending interactions. Engine pin and scoped-run checks reject reuse across human and loop boundaries; private resource transfer and web access have separate authorization checks. Waiting runs survive restart, active work is interrupted without automatic replay. Distinct chats may wait or run concurrently, one active run per chat; ordinary runs remain exclusive. Scheduling within a run is sequential. |

## Identity and data flow

```text
Workflow / Pipeline ID + revision -> immutable workflow_versions definition
Conversation ID -> pinned pipeline revision + seed + local bindings
Conversation ID -> conversation_runs -> Run ID -> frozen snapshot + attempts
Run ID -> events / interactions / artifacts -> node + port + attempt provenance
Conversation ID -> explicit document revision pins -> Markdown document versions
```

[Server executionInput](../apps/server/src/app/server.ts) resolves a conversation editor to its pinned graph and checks identity. Ordinary runs have no conversation association. A new turn selects prior history explicitly; branches and reviewed transfers create independent conversation records. Run snapshots can differ from the saved graph through chat preparation. Graph edits create a new revision and do not rewrite existing snapshots. Explicit adoption affects future turns. Portable definitions exclude local bindings and run history. The [separation guide](WORKFLOW_CONVERSATION_SEPARATION.md) describes legacy IDs and migration.

## Problematic boundaries and proposed separation

The following is a proposal, with no implementation approval implied.

| Proposed boundary | Responsibility | Current coupling to address |
|---|---|---|
| Pipeline | Versioned nodes, typed edges, bounded loops, declared capabilities and portable configuration. Registry and validation determine execution. | Chat recognition lives in the common contract barrel; topology and reserved IDs determine view eligibility and execution adjustments. |
| Run | Immutable prepared graph and input snapshot, explicit authorization, scheduling, attempts, artifacts and durable actions. | Engine imports chat continuation and branches on `chatTurn` and conversation identity for call counts, loop termination and admission. |
| View | Presentation and explicit user actions over the existing run API. A conversation adapter owns conversation identity, history selection and preparation. | The workbench coordinates chat submission, while Node Focus combines generic inspection with chat-specific controls. Conversation preparation adds executable snapshot nodes and wires. |

Proposed dependency direction is View → explicit preparation contract → Run → registry and Pipeline. The adapter may own chat-specific decisions before a run is submitted. The engine remains authoritative for validation, authorization and execution. Admission and turn bounds need an explicit policy contract before any extraction, since moving them can change concurrency or model-call limits. A view must never create a second executor or infer inputs from visual placement.

## Compatibility risks

- Preserve workflow format version, node type/version and wire identity, edge order, loop membership and historical topology recognition. Retain the supported legacy reconstruction paths and aliases until migration is separately approved.
- Preserve run IDs, artifact IDs, provenance, snapshots, event sequences, pending interaction IDs and single-use actions. Reopening historical runs must use their recorded graph and values.
- Preserve conversation revision pinning, independent bindings, branch origins, explicit document revision pins and private sensitivity. Changes to turn preparation must not leak private data or implicitly attach context.
- Preserve plan hashing, call budgets, private-transfer and web authorization, trusted provider resolution and no automatic replay. A stale plan or document selection must still be rejected.
- Existing direct callers can use ordinary graphs with conversation or research components. Avoid requiring chat recognition for generic graph execution. SQLite migration and portable export changes require separate compatibility review.

## Proposed stages 2–8

Each stage stops for owner review. These are suggested boundaries and acceptance criteria, not authorization to implement.

| Stage | Scope | Exit criteria |
|---|---|---|
| 2 | Specify a pipeline/run/view boundary and inventory public contracts and callers. | Reviewable interfaces and compatibility cases cover current chat and ordinary runs, with explicit policy decisions recorded. |
| 3 | Isolate chat preparation behind an explicit adapter using the existing engine. | Equivalent prepared snapshots, authorization and turn behavior pass characterization tests; ordinary runs remain independent. |
| 4 | Separate chat-specific admission, call counting and turn termination policy from generic scheduling. | Concurrency, bounded loops, cancellation and human recovery match current behavior under deterministic tests. |
| 5 | Separate chat contract exports and topology recognition while preserving public imports. | Existing definitions and legacy snapshots remain readable; renamed research branches and unsupported topologies retain their behavior. |
| 6 | Separate generic workbench actions from conversation presentation and submission. | Browser checks show canvas, generic run controls and chat send still use the same execution lifecycle and human actions. |
| 7 | Consolidate explicit document and research view adapters around existing registered nodes. | Ordinary graph and chat paths preserve revision pins, source evidence, privacy and approval gates without implicit network access. |
| 8 | Run compatibility and acceptance review across the complete separation. | Deterministic suite, production build and focused browser checks pass, migration and historical read evidence is recorded, and owner acceptance is requested. |

## Owner decisions

- Approve the proposed interface and placement of conversation admission and per-turn limits before stage 3 or 4.
- Decide whether future chat support should remain topology-specific or use a versioned capability declaration. Existing recognition remains supported in either case.
- Decide whether any new persistence migration or retention policy is justified. No schema change is needed for this audit.
- Approve any changes to external transfer, research capability, model-call semantics or UI action behavior separately.

## Verification

Existing tests already cover the requested boundaries. The [circuit tests](../tests/integration/circuit.test.ts) exercise ordinary registered components, immutable run inputs and historical evidence. [Conversation separation](../tests/integration/conversation-separation.test.ts) covers independent conversations, revision adoption and restart. [Research](../tests/integration/research.test.ts) covers registered search and source handling with a fixture gateway, ordinary graphs and chat turns. This stage extends that test to assert the saved graph stays unchanged, per-turn search and knowledge appear in the run snapshot only, and the next turn leaves the prior snapshot intact. [Markdown artifacts](../tests/integration/markdown-artifacts.test.ts) covers explicit version reads, pins, stale selection and restart. [Interlock](../tests/integration/interlock.test.ts) and [restart](../tests/integration/interlock-restart.test.ts) cover single-use actions, frozen continuation and no repeated upstream inference.

Node 24.24.0 `npm run check` passed lint, typecheck and 195 tests. `npm run build` passed with the existing Vite chunk-size warning. Production browser checks passed 3 tests with local fixtures using `npm run test:e2e -- tests/e2e/markdown-artifact-graph.spec.ts tests/e2e/conversation-separation.spec.ts tests/e2e/graph-workspace-correction.spec.ts --workers=1`. The initial restricted loopback test failed with EPERM; the authorized local fixture run passed. Full browser regression, clean install, physical hardware review, live services and owner acceptance were not run in this stage.
