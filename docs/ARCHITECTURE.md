# Platform architecture

The [conversation preparation adapter](CONVERSATION_PREPARATION.md) isolates snapshot preparation. The [server run policy](RUN_POLICY.md) supplies validated admission and loop bounds to the existing Engine.

The [pipeline-first audit](PIPELINE_FIRST_ARCHITECTURE_AUDIT.md) maps current chat dependencies and proposes future boundaries. Its proposals have no runtime effect.

Current implementation overview, audited at 8caac5b. The historical checkpoint notes below retain earlier design and acceptance context.

## Graph and execution

A portable workflow contains versioned nodes, typed ordered edges, layout, optional explicit group and bounded loop membership, budgets and binding placeholders. [Workflow schema](../packages/contracts/src/index.ts) defines the format. Groups and viewports affect presentation. Enabled edges determine inputs. [Graph validation](../apps/server/src/modules/workflows/domain/graph.ts) checks node configuration, ports, cardinality and topology. The [data registry](../packages/contracts/src/data.ts) defines exact wire compatibility, schemas and context hashes.

The [component registry](../packages/components/src/index.ts) registers handlers and manifests through the [SDK](../packages/component-sdk/src/index.ts). The [engine](../apps/server/src/modules/execution/application/engine.ts) plans a scope, resolves bindings and selected knowledge, checks authorization against a plan hash and captures a snapshot. It schedules sequentially, dispatches through the registry and validates outputs before committing artifacts. Streams are observations until a node commits. Bounded feedback and conditional routes use explicit graph metadata. Human actions persist a continuation and are single-use. Restart preserves waiting interactions and interrupts active work without replay. See [Execution](EXECUTION.md) and [Human interaction](HUMAN_INTERACTION.md).

Ordinary workflow runs occupy the workspace exclusively. Different conversations can run concurrently, with one active run per conversation. This does not imply parallel node scheduling. Node-only execution needs compatible recorded inputs or pins, and human or knowledge boundaries restrict reuse. See [engine](../apps/server/src/modules/execution/application/engine.ts) and [concurrency tests](../tests/integration/chat-turns.test.ts).

## Models and explicit data

[LLM Inference](../packages/components/src/index.ts) accepts input plus optional system, context, messages, model and generation settings. Connected values override documented local fallbacks. [Provider adapter](../apps/server/src/modules/providers/infrastructure/provider.ts) serializes Chat Completions, validates configured dialects and limits, and records sanitized request evidence. No implicit global conversation is injected. [Inference configuration](INFERENCE_CONFIGURATION.md) describes precedence and limits.

[Conversation components](../packages/components/src/conversation.ts) project explicitly addressed events into inputs and append committed responses. Conversations pin workflow revisions and own history and local provider choices. The [conversation repository](../apps/server/src/modules/chat-workspace/repository.ts) and [continuation service](../apps/server/src/modules/execution/application/conversation-continuation.ts) prepare supported chat turns. Chat controls can change per-turn snapshot configuration or select the documented off path. Search nodes belong to the saved graph; historical compatibility code reads older snapshots. The chat affordances recognize supported topology and IDs, so arbitrary graph compositions may require the canvas.

[Knowledge nodes](../packages/components/src/knowledge.ts) resolve selected profile sections and imported text files into Context with provenance and sensitivity. [Knowledge guide](PERSONAL_KNOWLEDGE.md) covers private selection and plan-bound external transfer approval. Files are explicit local copies up to 128 KiB, refreshed by reimport. They do not monitor directories. Profile updates require the current review and revision-bound application via [profile acquisition](../packages/components/src/profile-acquisition.ts).

[Markdown nodes](../packages/components/src/markdown-artifacts.ts) expose document revisions and proposals. [Document Workspace](CW_3_DOCUMENT_WORKSPACE.md) stores approved versions and creates registered local working files. Import requires review, revision and hash checks. It offers no automatic merge or arbitrary path access.

[Research nodes](../packages/components/src/research.ts) search and inspect sources through [search providers](../apps/server/src/modules/research/providers.ts). Brave and configured SearXNG receive authorized queries. Page reads enforce public HTTPS, DNS pinning and bounded responses. Search snippets and failed reads remain distinguishable. [Model Research Step](../packages/components/src/model-research.ts) offers only directly connected research tools under bounded graph routing. Native tool calls require supported dialects. See [Researcher](RESEARCHER.md), [Model-driven research](MODEL_DRIVEN_RESEARCH.md) and [web research](WEB_RESEARCH.md).

## Storage and presentation

[Store](../apps/server/src/shared/store.ts) owns SQLite WAL, migrations, instance lock and the local vault key. Default directory is ~/.thinking-circuits, overridable with CIRCUITS_DATA_DIR. Protect the entire directory and key. Definitions and immutable revisions, conversations and run links, execution snapshots, events, artifacts, pins, prompts, knowledge, document revisions and provider bindings have separate records. Many bodies contain sensitive plaintext. Credentials are encrypted with the local key. See [persistence](PERSISTENCE.md) and [conversation separation](WORKFLOW_CONVERSATION_SEPARATION.md).

The [workbench](../apps/web/src/pages/workbench/editor.tsx) composes the React Flow canvas, Node Focus, Operator Dock, history and console. [Conversation View](../apps/web/src/entities/conversation/index.tsx) projects recorded state and live events. The [chat workspace](../apps/web/src/features/chat-workspace/index.tsx) adds specialized controls to compatible graphs. Both views use the same execution and human-action lifecycle. Graph editing and viewing never trigger inference. See [graph-driven chat](GRAPH_DRIVEN_CHAT.md) and [workspace responsibilities](#c00531-workspace-responsibilities).

## Extend the platform

Inspect the [node catalog](NODE_CATALOG.md), [workflow authoring guide](WORKFLOW_AUTHORING.md) and [component development guide](COMPONENT_DEVELOPMENT.md). For a new process, first compose existing nodes. For new deterministic behavior, add a reviewed definition with manifest, config validation, typed ports, documentation, tests and capability declaration. Register it in createRegistry. Add a versioned type to the shared registry when needed. Use generic field and operator controls where possible. Validate the example and test execution through the registry. Source extensions are trusted code, manually reviewed and registered.

The [Fastify routes](../apps/server/src/app/server.ts) expose catalog, workflow, planning, run, interaction, knowledge, document and provider operations. The browser uses shared contracts and HTTP/SSE. The [architecture test](../tests/architecture/layers.test.ts) checks selected import boundaries. General tool execution, executable subworkflows, arbitrary filesystem access, autonomous scheduling and parallel node execution remain outside the current contract.

---

# Historical architecture notes

The following baseline descriptions and checkpoint statements are historical. The overview above and linked implementation take precedence for current behavior.

# Current architecture

Baseline C003.5. The audit of f611a62 remains historical. This document describes the checked-in implementation. Product targets live in [PRD](PRD.md), [DESIGN](DESIGN.md) and [ROADMAP](ROADMAP.md). See the [audit](ARCHITECTURE_AUDIT.md) for exceptions and evidence.

## System context

```mermaid
flowchart LR
  Operator --> Browser["Local browser"]
  Browser <-->|HTTP JSON and SSE| Server["Loopback Fastify"]
  Server <--> SQLite["SQLite WAL and local vault key"]
  Server -->|Explicit approved request| Provider["Configured Chat Completions endpoint"]
```

The server binds IPv4 loopback in apps/server/src/app/main.ts. Production serves dist/web through Fastify. Development runs Vite with an API proxy. No remote service is required for editing. A provider is contacted only on a run or an explicitly authorized probe.

## Packages and dependencies

```mermaid
flowchart TD
  Web["apps/web"] --> Contracts["packages/contracts"]
  Server["apps/server"] --> Components["packages/components"]
  Server --> SDK["packages/component-sdk"]
  Server --> Contracts
  Components --> SDK
  Components --> Contracts
  SDK --> Contracts
```

The web app consumes catalog DTOs over HTTP and imports only browser-safe contracts. Workspace packages export TypeScript source. scripts/build.mjs bundles server workspace imports and builds the Vite client. The SDK exposes registry and handler contracts, with a narrow optional inference service. The composition root creates the concrete registry.

## Frontend

```mermaid
flowchart TD
  App["app/main.tsx"] --> Page["pages/workbench"]
  Page --> Node["features/circuit-node"]
  Page --> Wire["features/signal-wire"]
  Page --> Save["features/workflow-persistence"]
  Page --> Console["features/execution-console"]
  Page --> Dialogs["features/providers and prompt-library"]
  Node --> Markdown["entities/markdown"]
  Page --> Shared["shared/api and execution-view"]
  Save --> Shared
  Wire --> Shared
  Dialogs --> Shared
```

The workspace owns tab lifecycle, active selection, global activity and the shared clipboard. Each open tab retains a Bench with its own React Flow provider, run selection and persistence hook. The hook owns editable graph and save coordination. The graph clipboard validates fragments and remaps identities. React Flow handles gestures and viewport presentation. Domain IDs and edges are stored in the portable graph, independent of React Flow types. The page translates between the two and duplicates some server connection checks for immediate feedback. Server validation is authoritative.

Imports generally follow FSD layer direction. The page is a large orchestration surface that composes feature entry points. The architecture test checks selected static imports, not all runtime cycles or backend layer rules. No widgets layer is currently needed.

## Backend

```mermaid
flowchart TD
  HTTP["app/server.ts routes and composition"] --> Engine["execution/application/engine"]
  HTTP --> Graph["workflows/domain/graph"]
  HTTP --> Providers["providers/infrastructure/provider"]
  HTTP --> Prompts["prompts/infrastructure/library"]
  HTTP --> Store["shared/store"]
  Engine --> Graph
  Engine --> Registry["RegistryPort"]
  Engine --> Gateway["ProviderGateway"]
  Engine --> Runs["RunRepository"]
  Runs --> SQLite["execution/infrastructure/sqlite"]
  SQLite --> Store
  Providers --> Store
  Prompts --> Store
  Components["components handlers"] --> SDK["component-sdk"]
  HTTP --> Components
```

Arrows include composition and interface implementation relationships. The engine receives interfaces, while graph validation and execution use shared contracts. HTTP routes directly access SQL for workflows and history lists. The provider adapter combines profile application logic, vault use, destination policy and HTTP transport. Prompt storage combines seeding and CRUD. These are practical module boundaries, with incomplete separation of application and infrastructure responsibilities.

## Runtime interaction

```mermaid
sequenceDiagram
  participant UI as Workbench
  participant API as Fastify
  participant E as Engine
  participant R as Registry
  participant P as Provider
  participant DB as SQLite
  UI->>API: PUT graph with revision
  API->>DB: Save definition and bindings
  UI->>API: POST plan
  API->>E: Validate and prepare
  E-->>UI: Hash and call count
  UI->>API: POST run with authorization
  E->>DB: Insert snapshot and queued event
  loop Sequential nodes
    E->>R: Execute with resolved inputs
    R->>P: Optional declared inference
    P-->>E: Content and usage callbacks
    E->>DB: Events and committed outputs
  end
  UI->>API: Subscribe to run events
  API-->>UI: Ordered SSE events
  UI->>API: Fetch run snapshot
```

See [Execution](EXECUTION.md), [State](STATE_MANAGEMENT.md), [Persistence](PERSISTENCE.md) and [Component development](COMPONENT_DEVELOPMENT.md) for details.

## C003 execution boundary

The generic component contract exposes requestInteraction and resume for human behavior. SQLite stores the pending request and serialized continuation alongside the run snapshot. The engine validates and commits the operator action before continuing the sequential schedule. See the [sequence and recovery diagrams](HUMAN_INTERACTION.md).

## C003.5 presentation boundary

The existing Bench composes the editor and OperatorWorkspace from the same graph, run subscription and action handler. The canvas remains mounted and sized while concealed. The workspace stores per-tab mode preferences. Manifest-declared controls describe eligible fields and text ports. Revisioned workflow definitions store exposure labels, order and optional collapsed results. The engine does not schedule or execute presentation controls.

## C003.5.1 split workspace

Operator interaction supplements the circuit editor. OperatorDock consumes the existing graph, manifest catalog, run snapshot and human action handler. The editor owns selection and explicit canvas navigation. The workspace owns per-workflow display preferences. No dock execution state or scheduler is introduced. Manifest default-exposure metadata supplies a read-only presentation fallback for legacy definitions.

## C003.6 presentation frames

The workflow document optionally stores Group Frames alongside nodes and edges. The canvas renders frames as presentation nodes without ports. The server validates membership and captures it in run evidence. Scheduling and dependency validation operate on computational nodes and edges only. See [Group Frames](GROUP_FRAMES.md).

## Monitoring presentation

The workbench renders the existing React Flow graph in read-only mode. The execution view and recorded runs remain authoritative. Monitor metrics derive from run attempts and provider evidence. No scheduler or graph format changes are introduced.

## C003.8 presentation

Node Focus and comparison are frontend views over the mounted editor, existing attempts and immutable snapshots. The configuration disclosure reads the stored run snapshot through the local API. Semantic zoom affects presentation only. The scheduler and data protocol remain unchanged. See [Interactive workspace](INTERACTIVE_WORKSPACE.md).

## C003.9 generation configuration

The shared type registry and component registry remain authoritative. Optional parameter ports are resolved from manifest declarations and node exposure. The provider adapter maps validated generation fields to the selected API dialect. The engine records resolution with the attempt. See [Inference configuration](INFERENCE_CONFIGURATION.md).

## C003.10 execution scopes

The existing sequential engine schedules disjoint bounded regions as collapsed DAG vertices and executes each body in topological order. Registry-declared routing emits only active outputs. Iteration attempts and artifacts retain separate identities. The same SQLite run body and durable interaction continuation store the iteration state. No additional executor or database table is introduced. See [Conditional execution](CONDITIONAL_EXECUTION.md).

## C003.10.1 adaptive interaction

The registered Adaptive Interaction component uses the existing human suspension boundary. Shared presentation renders the specification across the canvas, Operator Dock and Node Focus. Explicit state and conditional routing remain ordinary graph operations. No conversation engine or application-specific action dispatcher is introduced. See [Adaptive interaction](ADAPTIVE_INTERACTION.md).

## C003.10.2 presentation boundary

Group focus, minimap and camera following consume existing graph and run state. Viewport-only saves preserve the workflow execution revision. See [Graph navigation](GRAPH_NAVIGATION.md) for the future subgraph boundary.

## C004.1 knowledge boundary

The knowledge library owns revisioned SQLite profiles and imported text copies. A narrow resolver supplies explicitly selected resources to the existing executor. Registry manifests declare resource source kinds and components receive only their node-scoped resolved Context. Run snapshots freeze documents and revisions. The existing provider privacy gate controls external transfer. See [Personal Knowledge](PERSONAL_KNOWLEDGE.md).


## C004.2 profile acquisition

Know Thyself composes the existing executor with a profile snapshot, draft transformation, proposal, human review and a scoped profile application service. The runtime checks the direct review artifact against the accepted interaction. See [Know Thyself](KNOW_THYSELF.md).

## C005.1 programmable conversations

See [Programmable Conversations](PROGRAMMABLE_CONVERSATIONS.md) and the [targeted architecture audit](CONVERSATION_ARCHITECTURE.md) for the contracts, usage, limits and acceptance procedure.

## C005.3.1 workspace responsibilities

All surfaces consume the same editor graph, selected run and recorded attempts. The right panel hosts operation, results and contextual inspection. Inspection never creates an execution or changes graph semantics.

| Surface | Owns | Elsewhere | Navigation |
|---|---|---|---|
| Canvas | Graph construction, ports, inline edits and direct expansion | Long reading and complete evidence | Select to inspect, expand directly to Node Focus |
| Run bar | Global Run, Stop and runtime status | Component configuration | Start or stop the existing run |
| Contextual Inspector | Selected object, compact status and essential settings | Full output reading and raw evidence by default | Inspect from the canvas or guide; choose a detail tab |
| Node Focus | Detailed editing, recorded inputs, output and historical configuration | Graph construction | Open directly from a component or inspector |
| Operator | Author-exposed inputs, required human actions and final results | Unexposed inference settings and raw data | Operate tab in the shared right panel |
| Conversation View | Extended conversation and shared composer | General graph editing | Expand a conversation component |
| Results | Run and component result selection | Editing configuration | Results tab, then Focus or evidence |
| History | Previous executions | Current graph configuration | Select a run to inspect its recorded state |
| Console | Technical runtime events | Ordinary workflow inputs | Open Console and locate an event's component |

Selection updates inspection while Inspect is active. It does not switch an active Operate or Results view. Pending human actions remain directly accessible and share drafts with Focus and canvas. Following results remains opt-in. Closing the panel preserves its local width and mode. Workflow tabs retain independent panel preferences and run selection.

Component presentation metadata controls disclosure only. The registry and configuration schemas remain authoritative. Connected values, provider defaults and recorded resolutions retain their existing precedence and evidence boundaries.

## C005.3.2 right panel

Canvas selection opens contextual inspection. Explicit canvas clicks switch the shared panel to Inspect, including clicks on inline fields. Deselecting closes Inspect. Operate and Results remain explicit views. Detailed recorded evidence opens Node Focus using the existing run and draft state. Panel width and visibility remain local preferences. See [the review](C005_3_2_REVIEW.md).

## C006.3 settings boundary

The browser-safe settings registry describes scalar preferences, categories, defaults and validation. The local settings service persists validated overrides with revision checks. The application shell presents Settings alongside the existing provider editor. Workflow and node configuration remain in the existing contracts. The executor captures resolved preference inputs in its run snapshot and includes execution defaults in the plan hash. See [Settings](SETTINGS.md).

## Pipeline-first View actions

The [Conversation action adapter](../apps/web/src/features/node-focus/conversation-actions.ts) uses the Bench's shared start and human response handlers. It prepares the existing conversation scope and local provider binding. [Conversation Focus](../apps/web/src/features/node-focus/conversation-focus.tsx) owns presentation state and uses the workspace's shared human drafts. Generic [Node Focus](../apps/web/src/features/node-focus/index.tsx) retains configuration and result inspection. The Bench remains responsible for persistence, execution state and consent. See [Conversation preparation](CONVERSATION_PREPARATION.md) for review steps.

## Pipeline-first final review

The [final review](PIPELINE_FIRST_FINAL_REVIEW.md) traces Pipeline, Run, Conversation and View to their implementation and compatibility checks. The existing executor remains the only scheduler.
