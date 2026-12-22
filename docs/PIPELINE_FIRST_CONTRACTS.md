# Pipeline-first contracts

## Status and scope

Stage 2 of 8, 2026-12-21. Design review based on `9cd8b22` and the [stage 1 audit](PIPELINE_FIRST_ARCHITECTURE_AUDIT.md). The contracts below are proposals. No runtime, API, UI, SQLite or portable format changes are implemented. The owner must approve the decisions listed below before implementation begins.

Stage 3 was accepted by the owner. Stage 4 was accepted after diff review and is documented in [server run policy](RUN_POLICY.md). Stage 5 isolates [Conversation graph operations](CONVERSATION_PREPARATION.md) for owner review. See [the preparation guide](CONVERSATION_PREPARATION.md). Stage 4 policy changes remain unapproved. The descriptions below preserve the stage 2 design baseline.

## Confirmed current behavior

- [Engine.prepare](../apps/server/src/modules/execution/application/engine.ts) calls [prepareConversationContinuation](../apps/server/src/modules/execution/application/conversation-continuation.ts), then the injected `prepareChat`. It chooses conversation provider bindings through `chatProvider` when a conversation ID is present. It validates the prepared graph and computes the plan. `start` prepares again and checks the submitted hash and call count before persisting a cloned snapshot.
- [ChatWorkspaceService.prepare](../apps/server/src/modules/chat-workspace/service.ts) checks pinned document revisions and prepares the initial state, including reviewed returns. Continuation reconstructs prior history and applies chat controls. [withChatKnowledge](../packages/contracts/src/chat-knowledge-graph.ts) adds explicitly selected source nodes and wires to the execution graph. Historical search branches can be reconstructed by `baseChatSnapshot`. These transformations leave the saved pipeline unchanged.
- `chatTurn` changes the planned call count, admission and loop termination in [Engine](../apps/server/src/modules/execution/application/engine.ts). At a loop boundary it stops even if the condition is false and the iteration limit has not been reached. This applies to every loop encountered in a chat run. Planning counts each LLM node once in chat mode, otherwise up to its enclosing loop limit, and caps the plan at the run budget. Runtime also enforces the approved call count. The current planner can count nodes on inactive paths conservatively.
- [executionInput](../apps/server/src/app/server.ts) resolves conversation identity and pinned revision. Ordinary runs are exclusive. Different conversations may run concurrently, with one active run per conversation. Nodes within a run remain sequential. Human waiting occupies the relevant slot.
- [ConversationRepository](../apps/server/src/modules/chat-workspace/repository.ts) owns the conversation seed, revision, bindings and parent references. [SqliteRunRepository](../apps/server/src/modules/execution/infrastructure/sqlite.ts) stores snapshots, attempts, events, artifacts and pending continuations. Waiting actions survive restart and are single-use. Active work is interrupted without replay.
- [Bench.start and sendConversation](../apps/web/src/pages/workbench/editor.tsx) request runs and submit actions through the existing API. [Node Focus](../apps/web/src/features/node-focus/index.tsx) and [the composer](../apps/web/src/features/node-focus/daily-chat-composer.tsx) present controls and recorded data. Opening a view has no execution effect.

## Proposed responsibilities

| Boundary | Owns | Excludes |
|---|---|---|
| Pipeline | Versioned graph, node configuration, typed connections, explicit bounded loops, declared capabilities and binding placeholders | Conversation history, provider credentials, run state and view actions |
| Run | Prepared immutable snapshot, validated inputs and provenance, plan, authorization, effective limits, events, attempts, artifacts and cancellation | Knowledge of which UI requested it or how a conversation is rendered |
| View | Graph and result presentation, available actions, explicit requests to run or answer an interaction | Scheduling, provider access, hidden context and independent execution state |
| Conversation | Independent ID, history, branches, pinned pipeline revision, local bindings and explicit selection for the next turn | A scheduler, mutation of previous runs or automatic inclusion in ordinary graph inputs |

```mermaid
flowchart TD
  View["Canvas / Conversation View"] --> Requests["Explicit action boundary"]
  Requests --> Conversation["Conversation preparation"]
  Requests --> Preparation["Run preparation and planning"]
  Conversation --> Preparation
  Preparation --> Pipeline["Pipeline validation / registry"]
  Requests --> Run["Existing Run executor"]
  Preparation --> Snapshot["Validated snapshot and plan"]
  Snapshot --> Run
  Run --> Registry["Component registry"]
  Run --> Evidence["Run evidence / human actions"]
  Evidence --> View
```

The diagram shows logical responsibilities. The server remains the authority for preparing, approving and starting a run. Ordinary pipeline requests enter preparation directly. A conversation adapter supplies explicit prepared data and local binding selections through the same validation path. View code cannot submit trusted snapshots or policies.

## Proposed preparation contract

The following TypeScript describes internal server boundaries. Names are illustrative and do not introduce public APIs or persisted schemas. Existing contract types are reused where possible.

```ts
import type {
  WorkflowRecord, Workflow, ArtifactValue, RunScope, RunPlan, Authorization
} from '@circuits/contracts';

type ExecutionSelection = Pick<RunScope, 'mode' | 'nodeId' | 'runId' | 'usePins'>;

type ValueOrigin =
  | { kind: 'pipeline'; pipelineId: string; revision: number; nodeId: string }
  | { kind: 'artifact'; runId: string; artifactId: string }
  | { kind: 'resource'; resourceId: string; revision?: number; contentHash?: string };

type PreparedPipeline = {
  source: Pick<WorkflowRecord, 'id' | 'revision'>;
  graph: Workflow;
  selection: ExecutionSelection;
  origins: ReadonlyArray<ValueOrigin>;
  bindingIds: Readonly<Record<string, string>>;
};

type RunLimits = {
  maxModelCalls: number;
  activeSeconds: number;
  loopIterations: Readonly<Record<string, number>>;
};

type Admission =
  | { kind: 'exclusive' }
  | { kind: 'keyed'; key: string };

type ServerRunPolicy = {
  admission: Admission;
  loopCaps: Readonly<Record<string, number>>;
};

type PlannedRun = {
  pipeline: PreparedPipeline;
  limits: RunLimits;
  admission: Admission;
  plan: RunPlan;
  snapshotDigest: string;
};

// Server-owned preparation, never a request body accepted from a view.
interface RunPreparation {
  prepare(pipeline: PreparedPipeline, policy: ServerRunPolicy): Promise<PlannedRun>;
}

// Internal dispatch after the server verifies the approved plan.
interface RunDispatch {
  start(planned: PlannedRun, authorization: Authorization): Promise<string>;
}

type RecordedInput = {
  nodeId: string;
  port: string;
  values: ReadonlyArray<ArtifactValue>;
};

// Conversation module only. Legacy scope is interpreted at this boundary.
type ConversationTurnRequest = {
  conversationId: string;
  scope: RunScope;
};

interface ConversationPreparation {
  prepare(request: ConversationTurnRequest): Promise<PreparedPipeline>;
}
```

`RecordedInput` illustrates the existing typed artifact boundary for node-only execution and replay. It is not a new global input channel. The server validates source run ownership, fingerprints, ports and human boundaries before accepting recorded values. Normal inputs follow enabled graph edges.

A conversation service first loads the pinned revision and selected history, verifies ownership and document pins, and creates a server-owned prepared graph using the existing transformations. It supplies explicit local binding IDs and provenance. The source pipeline stays unchanged. Generic preparation validates the resulting graph through [validateGraph](../apps/server/src/modules/workflows/domain/graph.ts), resolves registered resources and trusted provider bindings, and computes the execution order, conservative call count, destinations, effective limits and authorization requirements. No provider or search request is needed to prepare a plan.

For stage 3, preserve the current order of `prepareConversationContinuation` followed by `ChatWorkspaceService.prepare`, including binding precedence and the existing start-time search readiness check. Resolve selections again on start so a detached document or changed binding cannot reuse an old plan. The adapter may wrap these functions initially. Its prepared graph is validated by the same graph validator used for ordinary runs.

The signatures describe a target separation. The server derives policy from trusted application rules, validates every loop ID and cap, and rejects unknown or excessive limits. Views cannot choose admission keys or raise limits. Stage 3 retained the existing policies while extracting preparation. Stage 4 implements generic effective limits and admission through the server policy, preserving the legacy scope and evidence. No generic field may be named or interpreted as a hidden chat flag.

### Provenance and plan binding

- Capture pipeline ID and revision, the prepared graph, selected artifact and resource identities, revision and sensitivity, resolved provider identity and revision, effective settings and scope. Use existing artifact source metadata and resource references where available. Do not copy credentials into evidence.
- The current hash covers the prepared workflow, destinations, bindings, call count, sources, derived status, privacy requirements, reused values, replay, fingerprints, resolved knowledge, budget and sampling. The existing start path recomputes and compares the hash and maximum calls. It separately checks private transfer and web approval.
- The proposed digest binds the complete effective execution snapshot, including scope, selection, admission and limits, to the reviewed plan. At start, re-resolve and compare before storing the exact verified snapshot. Reject changed revisions, bindings, resources, permissions or limits. Never trust a client-supplied digest as proof of approval.
- `Readonly` expresses intent only. Clone and validate server data at the boundary, avoid mutable references during execution, and persist the verified snapshot before dispatch. Resume reads that snapshot and the durable continuation.

Changing hash coverage, authorization requirements or persisted evidence requires owner review. Stage 3 must preserve the existing hash and API behavior. The stronger digest is a design option for a separately approved compatibility step.

### Limits and admission

The generic runner enforces effective limits against the graph budget and actual calls. A per-loop cap can only reduce the graph's declared maximum. The adapter may request a cap for each loop, and the server validates it. The existing chat behavior maps to a cap of one for every loop in that run. Preserve condition-first termination and historical `chat_turn` evidence. A new termination reason or stored field needs a compatibility decision.

Admission is acquired server-side before launch and held through human waiting. The default is exclusive. A trusted conversation adapter may request a keyed slot for the conversation ID, with distinct keys allowed concurrently and exclusive runs conflicting with every slot. Keys are server-derived and namespaced. This proposal preserves sequential scheduling inside each run. Cancellation and restart release or restore slots according to existing run state.

## Decisions and trade-offs

| Question | Options and recommendation | Consequences |
|---|---|---|
| One turn inside a loop | Keep the current chat branch temporarily, or use explicit per-run loop caps. Recommend validated caps after parity tests. Changing the saved loop is another option and would change ordinary runs. | Caps preserve the portable graph and bound work. Every loop currently stops after one chat iteration. Narrowing that behavior or changing stop reasons requires owner approval. |
| Model call planning | Count the full bound conservatively, or predict active paths precisely. Recommend conservative bounded counting using effective loop caps and the existing budget ceiling. | Avoid under-authorization when routing depends on runtime data. Match current chat and ordinary counts first, including inactive paths. A different estimate or budget policy needs owner approval. |
| Concurrent runs | Keep a single global slot, or allow exclusive and keyed admission. Recommend exclusive by default and server-owned conversation keys. | Preserve existing independent chats and ordinary exclusivity. Client-selected keys could bypass limits. Any change to admission or fairness requires owner approval. |
| Knowledge and documents | Inject global context, or use explicit registered source nodes and selected revisions. Recommend explicit sources in the prepared graph, with current chat adapters for per-turn selections. | Preserve private classification, pin validation and separate transfer approval. Implicit attachment risks disclosure. Durable document versions remain independent of run artifacts. |
| Chat availability | Recognize the current topology, or add a versioned capability declaration. Recommend current recognition initially, isolated behind the conversation adapter. | Existing IDs and topology still determine eligibility. A new capability declaration could broaden eligibility and requires owner approval. Unsupported graphs remain usable in the canvas. |
| Historical dynamic nodes | Rewrite old snapshots, or read them as recorded with the existing reconstruction helpers. Recommend read-only legacy handling. | Preserve IDs, wire order, provenance and pending interactions. Never reinterpret an old approval as a new one. Migration or removal of legacy readers requires owner approval. |

## Compatibility matrix

| Case | Current path | Proposed path | Regression checks |
|---|---|---|---|
| Ordinary graph | Workflow scope → registry and sequential engine | Direct generic preparation → same engine | Registered component, scoped runs, immutable snapshot and cancellation |
| Chat without search | Recognized graph → seed and history preparation → chat turn | Conversation adapter → generic preparation | Independent conversations, no implicit history, one turn and no search |
| Chat with search | Existing Boolean route and search configuration in snapshot | Adapter selects existing route → generic preparation | Search on/off, explicit web approval, saved graph unchanged |
| Model research | Recognized research topology, off/manual controls and bounded evidence | Adapter prepares explicit options and history → generic preparation | Tool routing, bounded calls, off path, no hidden evidence after edits |
| Knowledge and pinned documents | Chat selects sources; snapshot adds nodes and wires; server checks pins | Adapter resolves explicit selection → registered sources | Stale or detached pins rejected, private transfer gate, revision provenance |
| Human Interlock | Pending request and continuation stored with snapshot | Same generic durable action lifecycle | Single-use action, wrong run rejected, restart, no repeated upstream calls |
| Historical runs | Read recorded graph, attempts and artifacts | Read original snapshot with legacy compatibility | Old IDs and graph, dynamic nodes, aliases, no automatic replay |
| Branch and edit | New conversation or turn from selected event and history prefix | Conversation service prepares selected history for a new run | Branch isolation, edit/retry exclusions, prior run unchanged, explicit return review |

Existing evidence includes [conversation separation](../tests/integration/conversation-separation.test.ts), [research](../tests/integration/research.test.ts), [model research](../tests/integration/model-research.test.ts), [Markdown artifacts](../tests/integration/markdown-artifacts.test.ts), [interlock restart](../tests/integration/interlock-restart.test.ts) and [branching](../tests/integration/chat-branching.test.ts). Stage 3 should compare prepared graphs and plan outcomes using these fixtures and add only missing parity assertions.

## Owner decisions

1. Approve or revise the proposed boundary and the stage 3 extraction scope. Stage 3 preserves existing policy and storage.
2. Approve or revise per-run loop caps, conservative planning and keyed admission for stage 4. Confirm whether legacy termination evidence must remain byte-for-byte identical for new runs.
3. Decide whether to retain topology recognition long term or commission a versioned capability declaration. No declaration is introduced here.
4. Decide whether to adopt stronger plan binding and any new persisted evidence fields. No migration or changed authorization is authorized by this design.
5. Approve any change to external transfer, document selection, model budgets or concurrency separately.

## Revised stages 3–8

| Stage | Boundary | Completion criteria |
|---|---|---|
| 3 | Extract server-side conversation preparation behind an explicit adapter. Keep existing API, policy branches, hash and storage. | Equivalent prepared graphs, bindings, plans and authorization outcomes for ordinary and chat fixtures. Historical reads and stale pin rejection pass. No runtime policy changes. |
| 4 | After owner approval, express admission, effective loop caps and call planning as generic validated run policy. Remove engine chat branches only when parity is demonstrated. | Concurrent chat and exclusive ordinary runs, waiting slots, cancellation, limits and recovery match recorded behavior. No bypass through client policy fields. |
| 5 | Isolate chat topology recognition and contract exports while preserving existing imports and stored formats. | Supported and renamed search branches, unsupported graphs and legacy snapshots pass compatibility tests. No migration. |
| 6 | Separate view-level conversation actions from generic workbench controls using the same API and human action lifecycle. | Focused browser tests cover canvas Run, chat send, history, stop and pending actions. Opening views triggers no run. |
| 7 | Consolidate explicit Knowledge, document and research selection around existing registered nodes. | Ordinary and chat graphs preserve revision pins, privacy, search consent and source evidence. No implicit network access. |
| 8 | Review compatibility and acceptance across the completed separation. | Deterministic suite, production build and focused browser checks pass. Historical and restart evidence is recorded. Owner review remains separate. |

Each stage requires owner approval before the next. Stage 3 risks include preparation ordering, stale document pins, binding precedence, legacy snapshot reconstruction and accidental changes to plan hashes. Compare prepared data and plan outcomes using deterministic fixtures before changing call sites.

## Verification

Code inspection checked the linked implementation paths, current scope and authorization types, graph validation, snapshot construction, loop behavior and SQLite continuation. The proposed TypeScript block compiled against the existing exported types with Node 24.24.0 and the TypeScript compiler. A local file-existence check passed for 294 relative links across this proposal and the linked documentation map, audit, context and status. Anchor targets were not checked.

This stage changes documentation only. Runtime tests, production build, browser tests, clean install, live inference, search and provider probes were not run for this design review. Stage 1 results remain in the [audit](PIPELINE_FIRST_ARCHITECTURE_AUDIT.md). Owner approval is pending.

## Stage 6 implementation checkpoint

The [View action boundary](CONVERSATION_PREPARATION.md#view-actions-and-the-editor) separates client presentation and conversation actions while retaining the shared Bench start and human response handlers. Server contracts, topology recognition and run policy are unchanged. Stage 7 remains subject to separate owner approval.

## Stage 7 implementation checkpoint

The owner accepted stages 6 and 6.2 and approved stage 7. [Explicit source selection](SOURCE_SELECTION.md) documents the shared source mapping, snapshot-only research settings, pinned documents and existing authorization boundaries. The registry executor remains authoritative. Stage 8 requires separate approval.

## Stage 8 review

The owner accepted stage 7 and approved the final documentation and compatibility review. See the [final review](PIPELINE_FIRST_FINAL_REVIEW.md) for implementation boundaries, evidence and manual acceptance. PF-008 awaits owner acceptance.
