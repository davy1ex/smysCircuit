# C002.2 architecture audit

Baseline f611a62. This is an implementation review. The documentation checkpoint changes no runtime code, schema or dependencies. Findings and priorities are in [Technical debt](TECHNICAL_DEBT.md).

## Executive summary

SMYS Circuits is a local, single-operator visual DAG workbench. A React Flow presentation edits a portable graph. Fastify validates and persists it in SQLite, and a sequential engine dispatches registered handlers against a frozen run snapshot. Explicit wires supply committed values. An OpenAI-compatible adapter handles bounded inference and streaming. The browser observes persisted events and snapshots. No live provider was used in this audit.

Controlled Amnesia and Context Laboratory have working fixture-backed paths. Human Interlock and Copium Detector remain product targets. The implementation supports reviewed source extensions and generic controls, with limits around custom UI and new capabilities. The next workspace slice needs a state ownership change before adding tabs.

## Repository map

| Location | Ownership |
|---|---|
| apps/web/src/app | React boot and shared theme |
| apps/web/src/pages/workbench | Active editor, run controls, selection, import/export and view coordination |
| apps/web/src/features | Node cards, wires, persistence, console, provider and prompt dialogs |
| apps/web/src/entities/markdown | Restricted Markdown and local download |
| apps/web/src/shared | HTTP client, icons and run-view reducer |
| apps/server/src/app | Loopback entry point, Fastify routes and composition |
| apps/server/src/modules/workflows/domain | Graph validation, topological order and context migration |
| apps/server/src/modules/execution | Engine, repository port and SQLite implementation |
| apps/server/src/modules/providers | Gateway port, provider profiles, destination checks and HTTP adapter |
| apps/server/src/modules/prompts/infrastructure | Builtin seeding and revisioned prompt CRUD |
| apps/server/src/shared | SQLite, vault, process lock and safe errors |
| packages/contracts | Browser-safe schemas, types, type registry and request serialization |
| packages/component-sdk | Source handler and registry interfaces |
| packages/components | Builtin handlers and unregistered community example |
| examples/workflows | Runnable examples and future design fixtures |
| examples/profile, prompts | Design samples and human-readable prompt seeds, not live profile storage or prompt database |
| spec | Portable shape and context JSON schemas |
| tests | Unit, architecture, integration, browser and loopback provider fixtures |
| scripts | Development, production build, isolated browser server and historical capture helpers |
| docs | Current contracts, product targets, historical plans and evidence |

package.json defines npm workspaces for packages only, Node 24, and check/build/browser commands. tsconfig.json checks app, package and test sources. Vite builds the web app, esbuild bundles the server workspace sources, and the lockfile pins dependencies. dist and test-results are generated. See [Architecture](ARCHITECTURE.md) for diagrams and [Persistence](PERSISTENCE.md) for tables.

## Boundary assessment

Frontend imports largely follow FSD. The workbench page owns substantial application coordination and React Flow translation. The persistence hook owns one document. The shared execution reducer is independent of selection. The architecture test checks selected static imports and deliberate violations. It does not detect general cycles, dynamic imports or all backend layer violations. No complete cycle analysis was established by this audit.

Backend domain validation has no HTTP or SQLite dependency. Engine uses RunRepository, RegistryPort and ProviderGateway, but imports graph validation directly and implements planning, authorization, event production and persistence orchestration together. server.ts directly queries and updates workflow tables. Providers combines storage, policy and transport. Prompt library combines seeding and persistence. These are partial boundaries. Browser and server share types and exact compatibility, while client connection checks duplicate server graph rules for feedback. Server remains authoritative.

The default registry is created by createRegistry. Engine dispatch is generic by type/version, but context validation/migration, provider field conventions, capability planning and the Markdown sink authorization rule are special cases. There is no general plugin lifecycle or sandbox.

## Runtime evidence

[Execution](EXECUTION.md) traces planning, snapshot, ordered inputs, dispatch, provider callbacks, validation, commits and failure. [State management](STATE_MANAGEMENT.md) describes the single editor and run subscription. [Data protocol](DATA_PROTOCOL.md) traces context and exact request serialization. [API](API.md), [Security](SECURITY.md) and [Feature matrix](FEATURE_MATRIX.md) describe actual routes, trust and capabilities.

The production browser tests exercise fixture-backed editing, connection, isolation, export, execution visualization, cancellation and save conflicts. The integration suite exercises local HTTP, profile trust, private transfer denial, immutable snapshots, scoped runs, pins, replay and registered custom types. These tests do not establish live provider compatibility, physical trackpad behavior or owner acceptance.

## Extensibility

A deterministic or inference component can be registered in source without a new route, table or scheduler type switch. A custom type needs registration before its ports. Existing generic fields render automatically. A new field widget or custom renderer requires UI changes. Side effects and new service capabilities require explicit authorization, contracts and engine changes. The example in community-example.ts is tested through an injected registry and is absent from the default catalog. Follow [Component development](COMPONENT_DEVELOPMENT.md).

## C002.3 readiness

| Requirement | Existing foundation | Missing work |
|---|---|---|
| Multiple tabs | Workflow list and IDs | Open-document collection and tab lifecycle |
| Create, rename, duplicate, delete | Create and import; name in definition | Rename UI, duplicate policy, deletion API and reference handling |
| Independent viewport/editor | Graph layout and persistence hook | Per-workflow graph, selection, viewport and dirty state |
| Independent autosave | Revisioned serialized save | Per-document coordinator and safe in-flight switching |
| Independent history/activity | Run IDs, history endpoint, SSE | Workspace-owned subscriptions and global active-run visibility |
| Copy/paste groups | Stable node/edge IDs | Clipboard format, ID remapping, internal edge preservation and binding handling |
| Import into new tabs | Inert POST creation | Open new document in workspace |
| Demo library | Two example endpoints and JSON fixtures | Reusable catalog and open-as-copy interaction |

### Smallest coherent order

1. Introduce a workflow-keyed document store with active tab and per-document save coordination. Preserve existing single-run semantics. Test edits during saves, switching, conflicts and reload.
2. Add tabs and independent viewports, selection, history and run subscriptions. Keep active execution observable across switches and cancellation reachable. Test late responses and old events.
3. Add rename, duplicate and delete with explicit rules for local bindings, history and pins. Decide retention and deletion semantics before any destructive API. Existing schema has foreign keys without cascades, so deletion may require a migration or explicit transactional cleanup.
4. Add node/group copy-paste with fresh IDs, internal edges only, preserved ordering and explicit provider binding resolution. Validate on paste.
5. Open imports and reusable demo definitions as new tabs. Test inert import and no accidental provider calls.

No schema migration is inherently needed for in-memory tabs. Persistent open-tab sessions and deletion retention need owner decisions. The single server execution slot remains a constraint. Do not start C002.3 during this audit.

## Remaining uncertainties

Physical trackpad behavior, actual provider compatibility and owner acceptance remain unverified. No destructive security tests or live requests were performed. Full import-cycle analysis, high-volume retention behavior and crash timing across every transaction boundary remain unverified. See [Testing](TESTING.md) and [Status](STATUS.md).

## Inventory exceptions

The prompts/role-seeds.md text and PromptLibrary templates are separate copies. Runtime builtins come from library.ts, so editing the seed file does not update them. examples/profile files are sample material without a profile reader. At the audited checkpoint, Human Interlock and Copium Detector JSON files were design fixtures. Human Interlock is now implemented, and the planned Copium Detector is kept in examples/planned. Historical capture scripts and slice plans remain as evidence and are not runtime entry points. No application module was removed.

The old C001 plan and historical handoff describe earlier scope. The current catalog and API references supersede their implementation claims. The prior design documents describe targets such as separate attempt storage, gate persistence and file access that do not exist in the current schema.

## Extension assessment by contribution

| Addition | Changes required |
|---|---|
| Configurable LLM | Register a manifest, config and handler using infer. Declare llm and a resolvable provider field or source. Existing plan allows one call per handler. |
| Deterministic transformation | Register typed ports, config and handler. Existing generic renderer and persistence work with supported fields. |
| Custom type | Register a versioned JSON schema before components. Add producer and consumer tests. Exact identity only. |
| Custom UI | Extend field kinds and shared renderer or design a reviewed renderer registry. No runtime renderer plug-in exists. |
| Side effect | Requires new capabilities, authorization, receipts and failure/replay policy. Current SDK cannot safely provide an effect service. |

See [Component development](COMPONENT_DEVELOPMENT.md) for the practical procedure. The community example is tested through an injected registry. It is not in the default application catalog.

## Boundary details

Graph validation checks even disabled edges for endpoint compatibility and duplicate pairs. Only enabled edges affect cardinality and cycles. The client also checks reachability while connecting. Re-enabling a wire can still produce a server save rejection, which remains visible. This is a second validation path and merits regression coverage.

The source-only example registers custom types with the same registry used by execution. Config schema metadata and Zod validation are maintained separately. The architecture test scans import text and checks selected forbidden directions. No general cycle detector or complete backend dependency enforcement exists.

## C002.3 decisions

The workspace can reuse graph contracts, workflow IDs, the save hook's revision protocol, import creation and run endpoints. It needs a per-document owner for pending saves, viewport, selection and history. Keep server execution global while representing activity across tabs. Clipboard groups need fresh IDs and internal edge remapping. External edges and local bindings need explicit treatment.

Rename can update the existing definition revision. Duplication can reuse create with a deliberate local binding policy. Deletion needs an owner decision on historical runs, pins and bindings before an API is designed. No schema migration is necessary for in-memory tabs. Persistent tabs or destructive retention policies may require one. Demo library entries can reuse inert examples. No C002.3 implementation is included.

## Source evidence

| Question | Source anchors |
|---|---|
| Who validates and orders the graph? | [validateGraph](../apps/server/src/modules/workflows/domain/graph.ts) |
| Who selects scope and calls handlers? | [Engine.prepare, start, execute](../apps/server/src/modules/execution/application/engine.ts) |
| Who sends the actual HTTP body? | [Providers.infer](../apps/server/src/modules/providers/infrastructure/provider.ts), [buildChatPayload](../packages/contracts/src/request.ts) |
| Who owns active editor state? | [Bench](../apps/web/src/pages/workbench/index.tsx), [useWorkflowPersistence](../apps/web/src/features/workflow-persistence/index.ts) |
| Where are runtime types checked? | [DataTypeRegistry](../packages/contracts/src/data.ts), [ComponentRegistry](../packages/component-sdk/src/index.ts) |
| Where are records stored? | [Store](../apps/server/src/shared/store.ts), [SqliteRunRepository](../apps/server/src/modules/execution/infrastructure/sqlite.ts) |
| What proves extension dispatch? | [Community example](../packages/components/src/community-example.ts), [integration tests](../tests/integration/circuit.test.ts) |
| What proves UI behavior? | [Browser tests](../tests/e2e), [execution view tests](../tests/unit/execution-view.test.ts) |

## Verification coverage

The architecture test checks selected static dependency directions and rejects deliberate violations. It uses import matching and source assertions, so a passing result does not prove a fully acyclic module graph. Unit tests cover exact type compatibility, context hashing, ordering and serialization, graph rejection and run-view state. Integration tests exercise actual loopback HTTP and SQLite with deterministic responses. Browser tests run the production build and cover pointer and keyboard interactions, autosave conflicts, stream cancellation, context isolation and portability. See [Status](STATUS.md) for the audit run results.

The tests do not establish physical trackpad behavior, long-running storage pressure, exhaustive race freedom, live provider compatibility or a security audit of arbitrary trusted extensions. No destructive tests or external provider requests were performed.

## C002.3 implementation follow-up

The audit above describes the historical f611a62 baseline. C002.3 implements its recommended workspace sequence. The workspace retains one editor and save coordinator per open ID, with a global active-run indicator and a shared validated clipboard. Lifecycle uses revisioned definitions and explicit transactional deletion. The scheduler and portable format remain unchanged. See [State ownership](STATE_MANAGEMENT.md) and [Persistence](PERSISTENCE.md) for current behavior.

## C003 lifecycle follow-up

The generic component interaction contract and SQLite continuation preserve the frozen run at a durable waiting boundary. The engine retains one global slot. See [Human interaction](HUMAN_INTERACTION.md) for transitions, recovery and partial-run restrictions.

## C004.4 follow-up

The current [Copium Detector](COPIUM_DETECTOR.md) uses registered components. The planned JSON remains historical design material.
