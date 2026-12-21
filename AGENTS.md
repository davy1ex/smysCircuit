# AGENTS.md — repository operating contract

## Current orientation and documentation upkeep

Read [project context](docs/PROJECT_CONTEXT.md) and [documentation map](docs/README.md), [product vision](docs/PRD.md), [architecture](docs/ARCHITECTURE.md), [feature inventory](docs/FEATURE_MATRIX.md), [status](docs/STATUS.md) and [roadmap](docs/ROADMAP.md) before substantial changes. Consult [decisions](docs/DECISIONS.md), [backlog](docs/BACKLOG.md) and the relevant contracts and acceptance guides for the active slice. Check Git status and HEAD first.

SMYS Circuits is a composable visual platform. Chat Workspace is one supported view of graph-driven workflows. Verify capabilities through the registry, graph connections and executor. Check whether a UI control changes only snapshot configuration or introduces execution behavior. Preserve independent graph use.

At the end of each significant stage, update [PROJECT_CONTEXT.md](docs/PROJECT_CONTEXT.md) alongside the main documentation. Refresh its date, baseline commit, acceptance evidence, open issues and recommended next step. Keep it short enough for a Codex or ChatGPT handoff.

After changing behavior, update the affected contract, node catalog, usage guide, examples, tests and acceptance evidence. Update the inventory, decisions and roadmap when their claims change. Label evidence as code inspection, automated test, live run or owner acceptance. Keep old reports as dated checkpoint history and link to current sources. Record skipped checks and unresolved decisions. Never run live inference without owner approval.


## Mission
Build a local, observable, composable LLM circuit workbench. The video is an important acceptance scenario, not a reason to fake execution or hardcode a demo. Core UX and extensibility are product requirements.

## Documentation map for agents

Start with [README](README.md) for launch and [Operator guide](docs/OPERATOR_GUIDE.md) for the current interface. Read [Workflow authoring](docs/WORKFLOW_AUTHORING.md) and [Node catalog](docs/NODE_CATALOG.md) before proposing a new component. For source changes consult [Component contract](docs/COMPONENT_CONTRACT.md), [Component development](docs/COMPONENT_DEVELOPMENT.md), [Architecture](docs/ARCHITECTURE.md), [Data protocol](docs/DATA_PROTOCOL.md) and [Human interaction](docs/HUMAN_INTERACTION.md). Check [Technical debt](docs/TECHNICAL_DEBT.md), [Status](docs/STATUS.md) and [Acceptance](docs/ACCEPTANCE.md) for limits and evidence.

## Choosing an implementation

| Requested capability | Preferred implementation |
|---|---|
| New AI role | Prompt preset or configured LLM |
| New intellectual process | Workflow composed from registered components |
| Human confirmation | Human Interlock in approval or review mode |
| Human answer | Human Interlock in response mode |
| New deterministic data operation | Registered component |
| New data representation | Registered data type and schema |
| New operator field or text result | Manifest `OperatorControl` using existing editors |
| Specialized operator widget | Reviewed frontend and contract change |
| New execution semantics or side effects | Explicitly approved architecture and security change |

Inspect existing examples and the registry before adding code. Keep type IDs, versions, wire IDs, workflow format, persisted artifacts and human action contracts compatible. Use explicit migrations for incompatible changes. Operator presentation consumes the existing graph and run state. It must not create another execution engine.

## Before editing
1. Read README, PRD, DESIGN, ROADMAP, STATUS and the relevant normative documents. Check Git status and actual files. Do not assume a prior project exists in this repository.
2. Identify the owner-approved slice and acceptance IDs. For substantial work write a short plan with scope, constraints, tests and open issues. If a design conflict changes semantics, security, cost or demo requirements, stop for owner decision; minor choices may be documented and made locally.
3. Implement a coherent vertical slice. No speculative scaffolding for distant features. Do not silently drop a required demonstration to make a test suite pass.

## Boundaries
- TypeScript, React/FSD frontend, Fastify backend, shared browser-safe contracts, SQLite. Respect dependency rules in ARCHITECTURE.
- Workflow definitions, execution snapshots, artifacts, and reusable prompts are separate. Never smuggle a global conversation into node input. Never infer context from visual position.
- Component registry is the dispatch boundary. Do not add a type-specific switch to the scheduler when a component implementation suffices. New component contributions must include manifest, config validation, typed ports, deterministic test, documentation and any capability declaration.
- Untrusted workflow JSON is data, never executable code or auto-install instructions. Community source is manually reviewed and registered by the owner; do not imply a sandbox.
- Every model call is explicit and counted. A user clicking Run authorizes bounded ordinary inference through configured trusted providers. External destinations require explicit trust when first configured or changed. Sensitive transfers and side effects require separate authorization when introduced. Coding agents must obtain owner approval before any live inference, including probes. No implicit retries, external telemetry, uploads or credentials in logs, exported workflows or fixtures.
- No direct tool calling, arbitrary Python, broad filesystem access or new network capabilities unless explicitly approved in a later slice and threat-modeled.
- Show observed data. No fabricated token metrics, inner thoughts, successful executions or mock results represented as real.

## UX and product gates

Если пользователь вынужден читать инструкцию, чтобы выполнить элементарное действие, сначала рассмотри возможность изменить само взаимодействие.

Follow the dark neon instrument-bench visual direction and shared theme tokens in docs/UX.md from C001. Keep color and animation subordinate to real execution state and legibility. Canvas is the primary UI. Use the existing screenshot as a warning against admin-form UX. Autosave edits with revision checks and preserve failures visibly. Run must use the latest editor state without requiring manual save or routine consent. Keep ports, node controls, inline inputs, output viewers and observable states central; inspector supplements rather than replaces them. Test keyboard and mouse interaction, manual trackpad behavior on actual hardware, and real demo assembly. Do not require a separate chat screen for core workflows.

## Verification and delivery
- Use isolated temporary data, local deterministic provider fixtures, fake clocks where useful, negative tests and actual browser tests. Maintain regression suite. No external API required by default tests.
- Run clean install, lint, typecheck, unit, integration, architecture, build and production browser checks as applicable. Record commands, actual results and failures in docs/STATUS.md. A skipped gate is not a pass.
- Update affected docs, examples and schemas together; add CHANGELOG.md and HANDOFF.md as implementation begins. Keep docs/code English. Do not erase history.
- Commit a review checkpoint with clean worktree (or disclose exact blocker); never push, publish or tag a release without owner authorization. Owner product acceptance is separate from automated tests. Stop at the slice boundary. No completion tag before explicit approval. Do not claim cross-platform support without evidence.
- End with commit, actual test evidence, known limitations, launch/review steps and any decisions made without owner direction.

## C002 implementation notes

Prompt presets load by copying text. Explicit node runs require selected compatible committed inputs or pins. Replays use recorded inputs with current settings. Keep local pins, provider mappings and execution history out of portable definitions. The Controlled Amnesia example uses only registered components. C003 remains outside this checkpoint.

## C002.2 implementation notes

Use the shared type registry and exact compatibility rules. Context is ordered resolved text with application-computed hashes and preserved sensitivity. Keep messages and system instructions separate. Private external transfers require separate plan-bound authorization. Preserve legacy definitions and historical artifacts through explicit migration. Stop at C002.2 without a completion tag.

## Architecture audit checkpoint

The current architecture references describe C002.2 at f611a62. Consult docs/ARCHITECTURE_AUDIT.md, docs/TECHNICAL_DEBT.md and docs/STATE_MANAGEMENT.md for verified boundaries and C002.3 readiness. The audit changes documentation only. Do not start C002.3 without owner approval. Source extensions use the existing registry and generic field controls. New capabilities and side effects require separate design and authorization.

## C003 checkpoint

C003 is owner-approved for implementation and awaits owner acceptance. Human interaction uses the registered component contract, durable SQLite continuation and single-use actions. Keep the global sequential slot occupied while waiting. Partial runs and pins cannot reuse an interlock or its descendants to authorize new work. See docs/HUMAN_INTERACTION.md. C004 requires separate owner approval.

## Local visual evidence

Screenshots, photos, screen recordings and visual acceptance captures are local development evidence for agents and the developer on this machine. Store them in the ignored `.data/` directory or outside the repository. Never stage, commit, push or publish them to GitHub. Keep them out of shared documentation and review commits. Record verification results in text instead.

Before committing, check the staged file list for visual evidence. Keep intentional application assets such as approved icons and branding separate from local captures.

## User-facing acceptance and recording

Every future user-facing feature slice must include automated verification, an accessible demonstration workflow where applicable, manual acceptance instructions, portable example files and recording notes when relevant. A test fixture alone is insufficient as a user-facing demonstration. Keep the example inventory and acceptance guide current in docs/WORKFLOW_DEMOS.md and docs/ACCEPTANCE.md. Use configured providers without automatic inference. Obtain owner approval before live calls. C003.4 ends at recording preparation. C004 requires separate approval.

## C003.5 operator workspace

C003.5 adds workflow-derived operator presentation and expanded text and Markdown surfaces. Keep the same editor, persistence, execution and human interaction lifecycle. Exposure is portable and restricted to manifest-declared controls. Human requests remain accessible while waiting. Use deterministic fixtures for verification and obtain owner approval before live inference. Stop at C003.5. Monitor Mode and Genesis Machine are planned for C003.6. C004 requires separate approval.

## C003.5.1 correction

Operator interaction supplements the circuit editor. Keep the canvas visible alongside the right-hand Operator Dock. Use Follow Run and Selected Node with shared execution state and human drafts. Legacy defaults must exclude private context and system configuration. Preserve explicit exposure settings and the existing inference deadline. Stop for owner acceptance before C003.6 or C004.

## Standing documentation requirement

Every future component or feature must include user-facing usage, its contract, extension instructions where applicable, operator presentation capabilities and limits, an executable example where applicable, automated verification, a manual acceptance procedure and known limitations. Update the linked catalog and guides with the implementation. Documentation is part of acceptance.

## C003.5.3 provider runtime limits

Each provider call has a hard deadline and streaming inactivity monitoring. Preserve legacy 60-second defaults and record effective limits with execution evidence. Reasoning deltas may reset inactivity without being stored. Keep human waiting outside provider timers. Use deterministic fixtures for verification and obtain owner approval before live inference. Stop for owner review before C003.6 or C004.

## C003.6 group frames

C003.6 implements presentation-only Group Frames and Intellectual Department. Read [Group Frames](docs/GROUP_FRAMES.md) before editing frame metadata. Membership is explicit and exclusive. Frame movement preserves node layout. Run summaries use membership captured at run start. The existing scheduler and Operator Dock remain authoritative. Stop for owner acceptance before C003.7 or C004.

## C003.7 Monitor Mode and Genesis Machine

Monitor Mode shares the editor canvas, run state and Operator Dock. Presentation preferences stay local per workflow. Genesis Machine uses registered components and eight sequential inference calls. No automatic inference or repeated run series is authorized. See [Monitor Guide](docs/MONITOR_GUIDE.md). Stop for owner acceptance before C004.

## C003.8 interactive workspace

Node Focus, result navigation and comparison consume the existing graph and run state. See [Interactive workspace](docs/INTERACTIVE_WORKSPACE.md) for source references, extension limits, manual acceptance and fixture evidence. Preserve explicit human actions, private value disclosures, graph geometry and provider authorization. Stop at C003.8 for owner acceptance. C004.1 requires separate approval.

## C003.9 inference controls

Use the shared versioned numeric, Boolean, sampling and inference types. Keep provider dialect selection explicit and generation fields validated through the existing registry and adapter. The legacy output limit remains a ceiling. Parameter inputs are opt-in and use committed artifacts. Preserve local fallbacks, historical evidence and explicit provider authorization. See [Inference configuration](docs/INFERENCE_CONFIGURATION.md). Stop at C003.9 for owner acceptance. C003.10 requires separate approval.

## Branding & Application Shell checkpoint

Use the official name SMYS Circuits in user-facing material. Keep internal identifiers, stored data and workflow formats compatible. The desktop shell shares the existing canvas, execution state and Operator Dock. Node Library previews and discovery derive from the component registry and exact port compatibility. Store library preferences locally. Never execute a component while previewing or inspecting it. Stop before C003.10.

## Component documentation acceptance

Every new component must provide meaningful manifest metadata for its display name, description, category, version, author, searchable tags, usage examples, side effects and limitations. Describe each port and any fallback or configurable exposure. Include a documentation reference where available. Verify discovery, previews, search, registration and compatibility. Legacy definitions remain valid with visibly incomplete documentation until their authors supply it. Follow the [component contract](docs/COMPONENT_CONTRACT.md) and [development guide](docs/COMPONENT_DEVELOPMENT.md).

## C003.10 checkpoint

Conditional routing and bounded feedback use the existing sequential registry executor. Keep loop membership explicit, state typed, iterations finite and human actions single-use. Consult [Conditional execution](docs/CONDITIONAL_EXECUTION.md). Brain Gym v2 uses a numeric check alongside model evaluation. Stop for owner acceptance before C004.

## C003.10.1 adaptive interaction

Use [Adaptive interaction](docs/ADAPTIVE_INTERACTION.md) for workflow-defined actions, explicit state and shared human presentation. Preserve the existing durable interlock lifecycle and bounded execution. Direct actions require no intent classification. Stop for owner acceptance before C003.11 or C004.

## C003.10.2 graph navigation

Preserve explicit graph semantics and user layouts. Follow the [graph navigation guide](docs/GRAPH_NAVIGATION.md) for visual regions, viewport saves and opt-in following. Stop for owner acceptance before C003.11 or C004.

## C004.1 personal knowledge

Use the existing Context protocol and registry for explicit profile and file sources. Preserve resource identity, revision provenance, private selection and plan-bound external transfer approval. See docs/PERSONAL_KNOWLEDGE.md. C003.11 is deferred. Stop for owner acceptance before C004.2.


## C004.2 Know Thyself

Use the existing registry, bounded loop and durable human interaction. Profile writes require the exact current-run review and a revision-bound transaction. See [Know Thyself](docs/KNOW_THYSELF.md). Stop at C004.2 for owner acceptance. C004.3 and C003.11 remain deferred. C004.4 requires separate approval.

## C005.1 programmable conversations

See [Programmable Conversations](docs/PROGRAMMABLE_CONVERSATIONS.md) and the [targeted architecture audit](docs/CONVERSATION_ARCHITECTURE.md) for the contracts, usage, limits and acceptance procedure.

## Canonical roadmap

Use [the product roadmap](docs/ROADMAP.md) and [deferred backlog](docs/BACKLOG.md) for scope governance. New ideas enter the backlog. C005.1.2 stops before C005.2.

## C005.2 Component Workshop

Use the existing registry and generic presentation for reviewed source extensions. Presets copy only explicitly selected manifest-allowed configuration fields. Exclude provider bindings, knowledge selections and runtime evidence. See [Component Workshop](docs/COMPONENT_WORKSHOP.md). Stop for owner acceptance before C006.

## C005.3.1 workspace responsibilities

Keep graph construction and direct expansion on the canvas, global execution in the Run bar, and selected properties in the shared right panel. Use Node Focus for detailed editing, Results for recorded output, History for earlier runs and Console for technical events. Preserve human drafts and manually selected results across navigation. Prefer declarative field presentation and progressive disclosure. See the workspace responsibility matrix in docs/ARCHITECTURE.md.

## Optional local project board

If `.project-board/CURRENT.md` exists, read it before local project work. Consult `.project-board/README.md` for coordination rules. Keep the workspace private and outside Git.
