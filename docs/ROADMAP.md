# Current product sequence

C002.3 is the current implementation checkpoint, pending owner acceptance. C003 requires separate owner approval. The mandatory video demonstrations remain Controlled Amnesia, Human Interlock and Copium Detector.

| Slice | Outcome | Architectural prerequisites |
|---|---|---|
| C002.3 — Workflow Workspace | Implemented, owner review pending | Independent editors, lifecycle, clipboard, portability and examples |
| C003 — Human Interlock | Task Decoder and durable approve/edit/reject gate | Validated task schema, persisted gate decisions, resumable execution and single-use authorization |
| C004 — Human Profile & File Context | Explicit profile and authorized file sources | Local source bindings, file access threat model, sensitivity and destination-bound disclosure |
| C005 — Copium Detector | Reusable audit branches and synthesis | C004 sources, role contracts and fan-in; preserve uncertainty and human judgment |
| C006 — Component Workshop | Practical reviewed component contribution workflow | Existing registry, expanded developer tooling and review guidance |
| C007 — Circuit Architect, experimental | Explore assisted graph construction | Validated inert graph proposals and explicit execution authorization |
| C008 — Community & Release | Review community contribution and release evidence | License approval, security review, owner acceptance and real demo evidence |

No additional mandatory video scope is approved here. The [audit](ARCHITECTURE_AUDIT.md#c0023-readiness) proposes an implementation order for C002.3. Future slices require owner approval. The original sequence below is retained for historical context.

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
