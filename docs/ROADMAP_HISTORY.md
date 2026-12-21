> Historical planning record. Status and future scope in this file reflect earlier checkpoints. Use [ROADMAP](ROADMAP.md) for the current view.

# SMYS Circuits product roadmap

This is the canonical roadmap. Milestones describe direction and acceptance, with no committed dates. Each implementation slice requires owner approval. Historical commitments are retained below.

## P001 — Public Repository

**Status** Published as Developer Preview. Licensing, asset rights and security verification remain open.

- Objective and outcome — make the repository available for inspection and contribution.
- Scope — publication hygiene, licensing and third-party notices, asset rights and security review.
- Non-goals — a stable public release.
- Dependencies — owner review of rights and repository security settings.
- Acceptance — record licensing, asset and security verification in [Publication security](PUBLICATION_SECURITY.md).

## C005.1.2 — Usability & Discoverability

**Status** Implemented for owner review.

- Objective and outcome — operate existing workflows without learning the internal graph first.
- Scope — workflow guidance, template discovery, local readiness, conversation layout and graph navigation.
- Non-goals — new inference, global modes, autonomous assistance or executable subgraphs.
- Dependencies — existing registry, Operator Dock, planner and human interaction.
- Acceptance — isolated first-run walkthroughs, desktop layout checks, regression tests and owner review. See [Usability audit](C005_1_2_USABILITY.md).

## C005.2 — Component Workshop

**Status** Implemented for owner review. See [Component Workshop](COMPONENT_WORKSHOP.md).

- Objective and outcome — authors can create, validate and document reviewed components.
- Scope — extensible contracts, authoring, validation, documentation and contribution guidance.
- Non-goals — automatic installation of untrusted code or unrestricted execution.
- Dependencies — existing registry and component security review.
- Acceptance — a reviewed contribution passes contract, documentation and discovery checks.

## C006 — Public Release

**Status** Planned.

- Objective and outcome — a stable release with accessible public examples and onboarding.
- Scope — stability, release readiness, examples, onboarding and community outreach.
- Non-goals — automatic release or publication.
- Dependencies — P001 verification and owner acceptance of preceding slices.
- Acceptance — reproducible installation, regression evidence, reviewed examples and owner release approval.

## C006.5 — Release Engineering

**Status** Release candidate prepared for owner review.

The release review covers clean installation, production execution, migrations, privacy and first-run onboarding. See [release review](C006_5_RELEASE_REVIEW.md) and [manual acceptance](C006_5_ACCEPTANCE.md). Publication requires owner approval. C007 remains outside this checkpoint.

## C007.1 — Inference Metrics

**Status** Implemented for owner review. See [metrics](INFERENCE_METRICS.md) and [review](C007_1_REVIEW.md). C007.2–5 require separate approval.

## C007 — Inference Laboratory

**Status** Planned.

- Objective and outcome — compare measured inference behavior and budgets.
- Scope — token measurement, context usage, budgets, provider telemetry, cost, latency, quality evaluation and controlled model and harness experiments.
- Non-goals — unbounded runs or fabricated metrics.
- Dependencies — provider-specific measurement support and explicit budgets.
- Acceptance — reproducible experiments with observed metrics and missing measurements identified.

## C008 — Research Circuits

**Status** Planned.

- Objective and outcome — produce evidence-based, personalized research and news writing.
- Scope — web search, source extraction, multilingual research and fact-checking.
- Non-goals — unreviewed external publication.
- Dependencies — separately approved network capabilities and source provenance.
- Acceptance — traceable sources, bounded retrieval and reviewable factual claims.

## C009 — Agent Engineering

**Status** Planned.

- Objective and outcome — construct reviewed, bounded tool-enabled workflows.
- Scope — tool-enabled inference, MCP, Skills, LSP, controlled Python, Node.js and Docker, filesystem permissions, reusable subworkflows and Circuit Assistant.
- Non-goals — unrestricted access or autonomous application of graph changes.
- Dependencies — capability threat models, permissions and reviewed component contracts.
- Acceptance — bounded execution, explicit permissions and reviewable proposals with human approval.

Circuit Assistant has three future responsibilities. Explain Circuit describes real graph connections. Diagnose Circuit uses sanitized validation and execution evidence. Circuit Architect proposes reviewable changes using registered contracts, typed ports, serialization and graph validation. Provider configuration must be explicit. Private knowledge and execution data must never be automatically sent to external models.

## C010 — Automation

**Status** Planned.

- Objective and outcome — run approved workflows on bounded schedules or triggers.
- Scope — triggers, schedules, recurring execution, Telegram and external integrations.
- Non-goals — unbounded unattended execution.
- Dependencies — authorization, side-effect controls and durable execution limits.
- Acceptance — observable runs, bounded recurrence and explicit integration authorization.

## Dependencies and ordering

C005.2 precedes release hardening of community components. C007 instrumentation can inform later experiments but requires separate provider contracts. C008 network access and C009 execution permissions require separate security designs. C010 depends on authorized side effects and durable budgets. Any proposed reordering requires owner review.

## Deferred capabilities

See the separate [backlog](BACKLOG.md). Historical slice commitments and decisions follow.

---

# Current product sequence

C004.4 is implemented for owner review. C003.11 and C004.3 remain deferred.

| Slice | Outcome |
|---|---|
| C001 — Live Wire | Basic observable inference |
| C002 — Controlled Amnesia and explicit inputs | Explicit prompts, provider and context |
| C002.1 — Execution visualization | Observed node and wire activity |
| C002.2 — Data Protocol & Context | Typed, ordered context |
| C002.3 — Workflow Workspace | Independent workflow tabs and editing |
| C003 — Human Interlock & Human-in-the-Loop | Durable operator decisions and Brain Gym, implemented with owner review pending |
| C004 — Human Profile & File Context | Explicit local sources |
| C005 — Component Workshop & Community Extensions | Reviewed source contributions |
| C006 — Recording preparation and public release | Owner-approved release evidence |

Copium Detector uses explicit human principles in C004.4. Circuit Architect remains optional and experimental. Benchmarking, parameter sweeps, advanced instrumentation, loops, autonomous evolution, Python execution and parallel scheduling remain in the backlog. Future slices require owner approval.

## Historical roadmap

# Roadmap — fresh repository, gated vertical slices

Video target is urgent; timebox and simplify secondary features, not correctness. These are proposed slices, not measured durations or a promise of implementation in 24 hours. Owner approves each next slice. No reuse of predecessor completion tags.

| Slice | Working outcome | Exit gate |
|---|---|---|
| C001 — Live wire | New project, local provider settings, canvas, component registry, Text → LLM → Markdown Viewer, graph persistence, inspect streaming, cancel, fixture + approved smoke | A01–A08, A19 baseline; owner sees an actual wired model response. No admin-only foundation release. |
| C002 — Controlled Amnesia | Prompt and provider nodes, context adapters, typed fan-out, edge toggle, raw payload, partial execution, pins, portable JSON, comparison viewers | D1; A09–A13, A20. |
| C003 — Human Interlock | Structured Task Decoder, durable pause/edit/approve/reject, task executor, restart handling | D2; A14–A15. |
| C004 — Copium Detector | Editable profile, authorized file/folder sources, specialist roles and synthesis, side-by-side viewers, file sink | D3; A16–A18, A21. |
| C005 — Community & recording | Community example, contribution docs, license approval, example workflow roundtrip, performance and real demo evidence, recording UX | A22–A25 and D1–D3 manual owner acceptance. Video release candidate. |
| C006+ — Optional | Additional roles, bounded Repeat/Selector, IF, web search, Python, tools, workflow invocation, Telegram, parallel execution, plugins | Separate approved requirements, security and acceptance. |

P0 specialist roles not needed by D1–D3 (generator, judge, mutator, crossbreed) may be delivered in C004 or a small optional escalation after C005; any deferral is explicit in STATUS and requires owner agreement. No autonomous evolution promise for video release. Explicit Messages source can be built in C002; tests ensure it never injects unconnected history.

## Timebox strategy
Get a visible real circuit in C001, not weeks of groundwork. Then deliver D1, D2, D3 in order; record material incrementally. If deadline approaches, prioritize all three core demonstrations over secondary role presets, directory convenience or decorative scope visualization. If a must-have is missing, label the release partial rather than silently narrowing acceptance. No fake live outputs. The extension contract is present from C001, demonstrated by an actual community component by C005.

C002 includes the basic global Prompt Library and nine built-in templates. C004 retains profile and file sources, specialist components and synthesis. Owner acceptance remains separate from automated verification.

## C002.2 — Data Protocol & Context

The C002.2 checkpoint extends C002 with versioned shared data types, ordered context documents, explicit composition, deterministic request serialization and the Context Laboratory example. C003 remains outside this checkpoint. Owner acceptance remains pending.

## Upcoming direction

C003 Human Interlock and C004 Human Profile and File Context remain subject to owner approval. Instrumentation and Component Workshop, Circuit Architect, demonstration workflows and release preparation follow. Copium Detector and AI inspection stations should be assembled from reusable components. Exact slice boundaries remain open.

## C003.5 and next planned slice

C003.5 provides expanded reading and editing, workflow-derived Operator Mode and operator-ready demonstrations. Owner acceptance remains pending. C003.6 is planned for read-only Monitor Mode and Genesis Machine. Both require separate approval. C004 remains outside this checkpoint.

## C003.5.1 correction

C003.5.1 corrects the operator presentation and adds runtime failure diagnostics. Owner acceptance remains pending. C003.6 and C004 require separate approval.

## C003.5.3 runtime reliability

Per-profile runtime limits and timeout diagnostics are implemented for owner review. Monitor Mode, Genesis Machine and C004 remain outside this checkpoint and require separate approval.

## C003.6 — Group Frames and Intellectual Department

C003.6 adds presentation-only frames and the six-call department example. Owner acceptance remains pending. C003.7 Monitor Mode and Genesis Machine is the next planned slice and requires separate approval. C004 also requires separate approval.

## C003.7 — Monitor Mode and Genesis Machine

The shared read-only canvas presentation and portable eight-call Genesis example are implemented for owner review. Bounded Run Series remains in the backlog pending separate approval and a measured need. C004 requires separate approval.

## C003.8 checkpoint

Interactive component presentation, Node Focus, result comparison, semantic zoom and monitor refinements are ready for owner review after verification. C004.1 remains separately authorized.

## C003.9 checkpoint

Typed inference controls and Temperature Bench await owner acceptance. C003.10 conditional execution and bounded feedback loops require separate approval. C004 remains outside this checkpoint.

## C003.10

Conditional execution and bounded feedback are implemented for owner review. Brain Gym v2 demonstrates adaptive training with explicit state and finite budgets. C004 requires separate approval.

## C003.10.1

Adaptive human interaction adds workflow-defined actions, shared presentation and two portable examples. Owner acceptance remains pending. C003.11 and C004 require separate approval.

## C003.10.2 checkpoint

Graph readability and execution navigation await owner acceptance. Hierarchical subgraphs remain a separate future design. C003.11 and C004 require separate approval.

## C004.1 — Human Profile & File Context

C004.1 implements explicit local profiles, selected Context and bounded text-file copies for owner review. C003.11 Context Engineering & Resource Awareness is deferred and remains planned. Token instrumentation, folder access, Know Thyself, Deep Query and the complete Copium Detector remain outside this slice. C004.2 requires separate approval.


## C004.2 checkpoint

Know Thyself is implemented for owner acceptance. C003.11 and C004.3 remain deferred. See [Know Thyself](KNOW_THYSELF.md).

## C004.4

Copium Detector is implemented for owner acceptance as a four-call reusable composition. It provides independent logic, bias and values audits, followed by synthesis. See [Copium Detector](COPIUM_DETECTOR.md). C003.11 and C004.3 remain deferred.

## C005.1 programmable conversations

See [Programmable Conversations](PROGRAMMABLE_CONVERSATIONS.md) and the [targeted architecture audit](CONVERSATION_ARCHITECTURE.md) for the contracts, usage, limits and acceptance procedure.

## C006.2.2 follow-up — Chat Workspace and Deep Query

Chat with Memory is the existing bounded conversation foundation for a future Chat Workspace. A workspace would need explicit context selection and truncation, visible context provenance, a user stop action with defined cancellation behavior, conversation branching and replay, and separately authorized tool interfaces. The current circuit has no global chat history or automatic tool access. These capabilities require separate design and approval.

Deep Query remains a planned research circuit under C008, with reusable execution dependencies under C009. The intended path starts with a research question and scope, proposes a plan for review, retrieves permitted sources within a budget, extracts attributable evidence, checks claims against sources, and drafts a cited synthesis for review. The operator must be able to stop the work and inspect gaps. Existing bounded loops, typed routing, human review and structured checks can support parts of this path. Search, retrieval, provenance and source verification remain unimplemented capabilities. See [the catalog audit](C006_2_2_CATALOG_AUDIT.md) and [backlog](BACKLOG.md).

## C006.3 — Settings Architecture & Preferences

Implemented for owner review. The [Settings guide](SETTINGS.md) describes the registry, scopes and precedence. See the [review](C006_3_REVIEW.md) for production evidence. C006.4 Models & Providers Experience requires separate approval.

## C006.3.1 — Settings UI Polish

Grouped navigation and compact settings rows are implemented for owner review. See the [visual comparison](C006_3_1_SETTINGS_REVIEW.md). C006.4 requires separate approval.

## C006.4 — Models & Providers Experience

Implemented for owner review. Connection presets, explicit model discovery, local defaults and workflow return navigation use the existing provider adapter. See [Models & Providers](MODELS_PROVIDERS.md) and [acceptance](C006_4_REVIEW.md). C006.5 requires separate approval. Extension Manager and third-party installation remain deferred.

## C007.2 — Context Usage

Implemented for owner review. [Context Usage](CONTEXT_USAGE.md) covers request accounting, the laboratory and acceptance. C007.3–5 remain unstarted.

## Chat Workspace

Chat Workspace is a separate product direction. The owner prioritizes context control and branching, agreed Markdown artifacts, web search, then search over conversations and knowledge. Voice input and playback are low-priority backlog items.

| Slice | Outcome | Status |
| --- | --- | --- |
| CW.1 | Daily chat with streaming, cancellation, follow-up, history and recovery | Implemented for owner review |
| CW.1.1 | Generation visibility and context accounting in ordinary chat | Implemented for owner review |
| CW.1.2 | Direct chat entry and control of the next request's history and Knowledge | Implemented for owner review |
| CW.2 | Branching, selective transfer and reviewed context compression | Implemented for owner review |
| CW.2.1 | Branching UX Polish | Implemented for owner review |
| CW.3 | Agreed editable Markdown artifacts across chats | Proposed |
| CW.4 | Early C008.1 integration with search parameters and sources | Proposed |
| CW.5 | Search personal conversations and authorized knowledge | Proposed |
| CW.6 | Week of real-work evaluation | Proposed |

See [Chat Workspace specification](CHAT_WORKSPACE_SPEC.md), [CW.1 review](CW_1_REVIEW.md) and [CW.1.1 review](CW_1_1_REVIEW.md). CW.2 is implemented for owner review. See [CW.2 review](CW_2_REVIEW.md). CW.3–6 require separate approval.

### C007.3–5 and C008.1 dependencies

C007.3–5 remain planned under Inference Laboratory. Budget, cost, latency and quality experiments can inform chat without blocking CW.1. Preserve their separate approval gates.

C008.1 is proposed as an early bounded search and retrieval foundation for Chat Workspace. Support natural-language overrides such as Reddit and a two-year period, show the effective parameters and visited sources, and cite evidence in answers. Connector availability, access permissions and budget enforcement require design approval. C008 retains its broader research direction. C009 remains responsible for separately authorized tools and project access. C010 remains responsible for automation. No search or tool capability is implemented in CW.1.
