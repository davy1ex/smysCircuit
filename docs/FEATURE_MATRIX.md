# Feature inventory

Current inventory at 8caac5b. Evidence links identify coverage, with actual runs recorded in [Status](STATUS.md). Implemented means code exists and the cited tests cover a path, not owner acceptance or live provider quality. The older slice inventory follows as history.

| Capability | Status | Implementation and tests | Limits |
|---|---|---|---|
| Graph editing and typed ports | Implemented | [Schema](../packages/contracts/src/index.ts), [validation](../apps/server/src/modules/workflows/domain/graph.ts), [graph tests](../tests/unit/graph.test.ts), [workspace browser](../tests/e2e/workspace.spec.ts) | Exact wire types; layout does not imply data flow. |
| Registry and extensions | Implemented | [Registry](../packages/component-sdk/src/index.ts), [components](../packages/components/src/index.ts), [workshop tests](../tests/integration/component-workshop.test.ts) | Reviewed source and local presets; no untrusted code installation. |
| Execution and observation | Implemented | [Engine](../apps/server/src/modules/execution/application/engine.ts), [circuit tests](../tests/integration/circuit.test.ts), [visualization](../tests/e2e/execution-visualization.spec.ts) | Sequential nodes, bounded loops, partial execution and cancellation. Ordinary runs exclude concurrent conversations. |
| Models and metrics | Implemented | [Provider adapter](../apps/server/src/modules/providers/infrastructure/provider.ts), [metrics tests](../tests/integration/inference-metrics.test.ts), [generation tests](../tests/integration/generation.test.ts) | Compatible Chat Completions, explicit dialects and limits. Usage depends on provider; cost is estimated. |
| Context and memory | Implemented | [Types](../packages/contracts/src/data.ts), [context tests](../tests/unit/context.test.ts), [usage tests](../tests/integration/context-usage.test.ts) | Explicit wires and ordered documents. Token estimates are heuristic when provider counts are absent. |
| Local Knowledge | Implemented | [Sources](../packages/components/src/knowledge.ts), [resource tests](../tests/integration/knowledge-resources.test.ts), [guide](PERSONAL_KNOWLEDGE.md) | Selected profile section or imported text copy up to 128 KiB. No folder watcher. Private transfer needs separate approval. |
| Human review and feedback | Implemented | [Interaction](../packages/components/src/adaptive-interaction.ts), [restart tests](../tests/integration/interlock-restart.test.ts), [feedback tests](../tests/integration/feedback.test.ts) | Durable single-use actions, finite loops. Profile writes require current-run review. |
| Conversations | Implemented, topology limited | [Conversation nodes](../packages/components/src/conversation.ts), [chat tests](../tests/integration/chat-turns.test.ts), [separation](../tests/integration/conversation-separation.test.ts) | Independent histories and explicit transfers. Chat controls recognize supported graphs; arbitrary graphs use the editor. |
| Document workspace | Implemented | [Working copies](../apps/server/src/modules/markdown-artifacts/working-copies.ts), [conflict tests](../tests/integration/markdown-working-copies.test.ts), [browser](../tests/e2e/document-workspace.spec.ts) | Versioned Markdown, reviewed imports, no automatic merge or arbitrary paths. |
| Search and source reads | Partial external coverage | [Research nodes](../packages/components/src/research.ts), [network tests](../tests/integration/research-network.test.ts), [SearXNG tests](../tests/integration/searxng.test.ts) | Brave and SearXNG, bounded public HTTPS reads. Sites and upstream engines may block access. Dates can be unknown. |
| Standalone Researcher | Implemented, owner review pending | [Guide](RESEARCHER.md), [graph](../examples/workflows/34-researcher.json), [integration](../tests/integration/researcher.test.ts), [browser](../tests/e2e/researcher.spec.ts) | Two searches, one selected page and three model calls at most. Tool quality depends on the model. |
| Model-driven research | Implemented, model quality unverified generally | [Research step](../packages/components/src/model-research.ts), [integration](../tests/integration/model-research.test.ts), [browser](../tests/e2e/model-research.spec.ts) | Direct connected research tools, bounded choices. Native tool support varies by model and dialect. |
| Canvas and operator views | Implemented | [Editor](../apps/web/src/pages/workbench/editor.tsx), [graph workspace browser](../tests/e2e/graph-workspace-correction.spec.ts), [operator tests](../tests/e2e/operator.spec.ts) | Views share execution state. Physical trackpad acceptance is separate. |
| Templates and portability | Implemented | [Catalog](../apps/server/src/modules/workflows/templates/catalog.ts), [examples](../examples/workflows/), [gallery tests](../tests/integration/template-gallery.test.ts) | Definitions exclude local credentials, runtime data and resource bindings. Example result cards are illustrative. |
| General agents and automation | Planned | [Roadmap](ROADMAP.md), [backlog](BACKLOG.md) | No general shell, MCP, scheduler or executable subworkflow. Bounded research is a narrower capability. |
| Cross-history search and ephemeral chat | Planned / unresolved | [Chat specification](CHAT_WORKSPACE_SPEC.md), [backlog](BACKLOG.md) | Library filtering exists. No unified derived index or verified ephemeral retention contract. |

---

# Historical slice inventory

The following entries describe earlier checkpoints. Some limits and planned labels have since changed. Use the current table and linked code above for present behavior.

# Feature inventory

This inventory retains historical slice entries. Evidence names point to tests, not owner acceptance.

| Capability | Status | Behavior and implementation | Evidence | Limits |
|---|---|---|---|---|
| Workflow creation | Implemented | POST workflows, New dialog | controlled-amnesia.spec, circuit.test | Independent open editors |
| Saving | Implemented | Revisioned autosave, persistence hook | live-wire delayed save/conflict | No durable unsaved drafts |
| Switching | Implemented | Independent tabs, autosave and viewport | workspace.spec | Drafts remain in memory until saved |
| Renaming | Implemented | Library edits definition name with revision check | workspace.spec | Local operation |
| Workflow duplication | Implemented | Independent identity and safe local bindings | workspace.spec, circuit.test | No history or pins copied |
| Workflow deletion | Implemented | Confirmed transactional deletion | workspace.spec, circuit.test | Removes that workflow’s local history |
| Canvas | Implemented | React Flow pan, zoom, drag, resize | live-wire, execution-visualization | Physical trackpad pending |
| Node creation/configuration | Implemented | Catalog and inline fields, circuit-node | controlled-amnesia, context-laboratory | Generic controls only |
| Node reuse | Implemented | Duplicate or copy selected groups with internal wires | graph-clipboard.test, workspace.spec | Cross-workflow providers require selection |
| Connections | Implemented | Typed ports, toggle and order | context-laboratory, graph.test | Server authoritative |
| Prompt library | Implemented | Revisioned CRUD and copy into node | circuit.test, controlled-amnesia | Builtins read-only |
| Provider management | Partial | Create/edit, trust, probe, environment profile | circuit.test, live-wire | No delete UI or route |
| Context | Implemented | Ordered documents and adapters | context.test, context-laboratory | No file/profile sources |
| Execution | Implemented | Workflow, node, upstream, replay, local pins | circuit.test | Sequential single slot |
| Streaming | Implemented | SSE events, partial preview, cancel | live-wire, circuit.test | Snapshot polling behind UI |
| Artifact inspection | Implemented | Node outputs, input and raw request tabs | live-wire, context-laboratory | Local sensitive data visible |
| Run history | Implemented | Latest 50 per workflow, independent selection | workspace.spec, circuit.test | No individual retention UI |
| JSON portability | Implemented | Import creates a new tab, export definition | workspace.spec, circuit.test | Local mappings excluded |
| Community extensibility | Partial | Trusted source registry example | custom type integration test | Manual registration, no custom renderer plug-in |
| Human Interlock | Implemented | Durable approval, review and response | interlock tests | One global execution slot |
| Brain Gym | Implemented | Single exercise, human answer and explicit context | human-interlock.spec | No curriculum or learning benefit claim |
| Copium Detector | Implemented, owner acceptance pending | Four-call reusable decision audit | copium-detector integration and browser tests | Live model quality unverified |
| Example library | Implemented | Seven recording workflows and Context Laboratory diagnostics | recording-collection.spec, circuit.test | Live model review pending |

See [Audit](ARCHITECTURE_AUDIT.md) and [Testing](TESTING.md) for verification scope.

## C003.5 additions

| Capability | Status | Evidence | Limits |
|---|---|---|---|
| Operator Mode | Implemented | operator.spec, operator.test | Workflow-derived controls only |
| Expanded text and Markdown | Implemented | expanded-surfaces.spec, markdown.test | Clipboard support depends on browser permissions |
| Operator demonstrations | Implemented | operator.spec, circuit.test | Context Laboratory remains diagnostic |

## C003.5.1 correction

| Capability | Status | Evidence | Limits |
|---|---|---|---|
| Operator Dock | Implemented | operator.spec | Desktop split view, per-workflow browser preferences |
| Legacy presentation defaults | Implemented | operator.spec | No saved definition rewrite |
| Sanitized failure diagnostics | Implemented | circuit.test, operator.spec | Historical runs may lack diagnostic codes |

## C003.5.3 provider runtime limits

| Capability | Status | Evidence | Limits |
|---|---|---|---|
| Per-profile deadlines and output limit | Implemented | provider-runtime.test, provider-limits.spec | OpenAI-compatible Chat Completions only |
| Streaming inactivity and hard deadline | Implemented | provider-runtime.test, circuit.test | Generation deltas reset inactivity |
| Failure evidence | Implemented | circuit.test, operator.spec | Historical attempts may lack structured diagnostics |

## C003.6

Visual frames support explicit membership, movement, resizing, fit, clipboard reuse and derived run summaries. Intellectual Department uses six ordinary inference components. Nested frames and executable subworkflows remain outside scope. See [Group Frames](GROUP_FRAMES.md).

## C003.7 additions

| Capability | Status | Evidence | Limits |
|---|---|---|---|
| Monitor Mode | Implemented | monitor.spec, genesis-monitor.spec | Browser-local presentation preference |
| Genesis Machine | Implemented | genesis-monitor.spec, circuit.test | Eight sequential calls, live quality unverified |
| Bounded Run Series | Backlog | None | Each take requires explicit Run |

## C003.8

| Capability | Behavior | Evidence | Limits |
|---|---|---|---|
| Node Focus | Full-screen manifest-driven editing and reading | interactive-workspace.spec.ts | Existing field kinds |
| Result comparison | Explicit run and component selectors | result-history.test.ts, interactive-workspace.spec.ts | Text outputs |
| Semantic zoom | Hysteresis with stable graph geometry | semantic-zoom.test.ts | Physical trackpad review pending |
| Monitor | Actual previews and separated telemetry | genesis-monitor.spec.ts | Sequential runs |

## C003.9

Typed primitives, provider-aware settings, optional parameter ports and Temperature Bench are implemented. Provider compatibility is configured manually. Fixture requests verify transmitted fields. Live model behavior remains unverified. See [Inference configuration](INFERENCE_CONFIGURATION.md).

## C003.10

Structured inference, typed logic, Boolean routing, branch merge, bounded feedback, durable repeated human interaction and iteration history are implemented. Brain Gym v2 is the editable acceptance example. Nested loops, arbitrary cycles and external tools remain outside scope.

## C003.10.1

Workflow-defined human actions, structured results, explicit session state and shared interaction presentation are implemented. Text fields, buttons, scalar state and progress are supported. Specialized widgets and persistent human profiles remain outside this slice. See [Adaptive interaction](ADAPTIVE_INTERACTION.md).

## C003.10.2

Implemented graph overview, group focus, optional canvas follow, minimap and execution location. Hierarchical computational subgraphs remain future work. See [Graph navigation](GRAPH_NAVIGATION.md).

## C004.1

| Capability | Status | Evidence | Limits |
|---|---|---|---|
| Personal profiles | Implemented | knowledge-resources and knowledge browser tests | Local plaintext, explicit save |
| Selected Context | Implemented | knowledge integration tests | One section per source node |
| Local file copies | Implemented | knowledge demo tests | 128 KiB text, explicit refresh, no folders |
| Profile updates from workflows | Planned | Change-set schema only | Separate approval and write component required |


## C004.2

| Capability | Status | Evidence | Limits |
|---|---|---|---|
| Know Thyself | Implemented, owner acceptance pending | Interview integration and browser tests | Bounded local workflow |
| Approved profile updates | Implemented | Transaction, conflict and authorization tests | Direct current-run review required |

## C004.4

The [Copium Detector](COPIUM_DETECTOR.md) uses existing components, Operator Dock and Node Focus. Explicit source wires control selected profile context. The local fixture verifies fresh runs and recorded comparison. No new component or runtime is required.

## C005.1 programmable conversations

See [Programmable Conversations](PROGRAMMABLE_CONVERSATIONS.md) and the [targeted architecture audit](CONVERSATION_ARCHITECTURE.md) for the contracts, usage, limits and acceptance procedure.
