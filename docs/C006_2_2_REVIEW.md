# C006.2.2 — Template Catalog & Use Cases

## Scope and decisions

The audit reviewed the [roadmap](ROADMAP.md), [C006 library audit](C006_LIBRARY_AUDIT.md), [C006.1 review](C006_1_REVIEW.md), [C006.2 review](C006_2_REVIEW.md), [Component Workshop](COMPONENT_WORKSHOP.md) and the portable template registry.

The catalog now presents 18 active entries and 11 historical demonstrations. The seven Core graphs retain their original IDs. Brain Gym v3 is the current Brain Gym. The original and v2 remain in the archive. Chat Reconstructed is the existing Chat with Memory graph and remains searchable by its former name. The Useless Messenger has the same node configurations, connections and loop as Intellectual Conference and is archived. No saved project or portable graph was migrated or deleted.

The [complete old/new catalog table and per-entry audit](C006_2_2_CATALOG_AUDIT.md) include audience, task, inputs, expected output, limits, distinctions and registered node counts.

| Placement | Before | After | Reason |
| --- | ---: | ---: | --- |
| Core | 7 | 7 | Common tasks remain the starting point. |
| Applications | 11 | 5 | Current adaptive practice, interview, profile review, claim checks and proposal review. |
| Laboratory | 7 | 5 | Context, sampling and position experiments remain discoverable. |
| Playground | 4 | 1 | Genesis remains a distinct exploratory sequence. |
| Archive | 0 | 11 | Historical versions and mechanism demonstrations retain their IDs. |

## Core tasks

| Template | User task | Inputs | Result |
| --- | --- | --- | --- |
| Basic Inference | Ask one question | Question, model | One answer |
| Chat with Memory | Continue a conversation | Messages, model | Bounded conversation |
| MultiChat | Explore perspectives | Topic, model | Three independent responses |
| Document Analysis | Review a document | Selected local text file, model | Key points and questions |
| Personal Assistant | Get profile-aware help | Question, selected profile section, model | Personalized answer |
| Draft → Critique → Rewrite | Revise a text | Writing brief, model | Draft, critique, rewrite |
| Model Comparison | Compare models | Question, two bindings | Two responses |

## User path

1. Open Templates and filter Core. Search also matches former names and use-case text.
2. Inspect a card. Review the prepared result, inputs, limits and resources. Switch to View graph to inspect the structure.
3. Select a local profile section or document when requested, then choose Use template. A new editable project opens without starting a run.
4. Open Workflows to find the saved copy. Repeating Use template intentionally creates another independent copy.
5. Browse archive for old versions. Inspect a current alternative where available.

Use an isolated local database for acceptance. Configure a provider only when separately authorized to run. Inspect search, filters, keyboard dismissal, scrolling, resource selection and the archived successor link at both desktop sizes.

## Production screenshots

The before and after captures use production builds and the same isolated initial database. Preview data is fictional. Creation screenshots follow an explicit Use template action in that isolated database.

| Surface | 1280 × 800 | 1920 × 1080 |
| --- | --- | --- |
| Gallery before / after | [Before](images/c00622/before/gallery-1280.png) · [After](images/c00622/after/gallery-1280.png) | [Before](images/c00622/before/gallery-1920.png) · [After](images/c00622/after/gallery-1920.png) |
| Core before / after | [Before](images/c00622/before/core-1280.png) · [After](images/c00622/after/core-1280.png) | [Before](images/c00622/before/core-1920.png) · [After](images/c00622/after/core-1920.png) |
| Applications | [1280](images/c00622/after/applications-1280.png) | [1920](images/c00622/after/applications-1920.png) |
| Archive | [1280](images/c00622/after/archive-1280.png) | [1920](images/c00622/after/archive-1920.png) |
| MultiChat result / graph | [Result](images/c00622/after/multichat-1280.png) · [Graph](images/c00622/after/multichat-graph-1280.png) | [Result](images/c00622/after/multichat-1920.png) · [Graph](images/c00622/after/multichat-graph-1920.png) |
| Created editor / saved workflow | [Editor](images/c00622/after/created-editor-1280.png) · [Workflows](images/c00622/after/saved-workflow-1280.png) | [Editor](images/c00622/after/created-editor-1920.png) · [Workflows](images/c00622/after/saved-workflow-1920.png) |

Enlarged examples at 1280 include [Basic Inference](images/c00622/after/hello-intelligence-1280.png), [Chat with Memory](images/c00622/after/chat-reconstructed-1280.png), [Document Analysis](images/c00622/after/document-analysis-1280.png), [Personal Assistant](images/c00622/after/personal-assistant-1280.png), [Draft → Critique → Rewrite](images/c00622/after/draft-critique-rewrite-1280.png), [Model Comparison](images/c00622/after/model-comparison-1280.png), [Brain Gym](images/c00622/after/brain-gym-1280.png) and [Copium Detector](images/c00622/after/copium-detector-1280.png).

Visual inspection confirmed readable preview compositions, category and archive controls, and a scrollable details body with actions kept visible. Owner recognition and physical trackpad acceptance remain open. Capture with `node scripts/capture-c00622.mjs before` or `after --create` against an isolated production server at `SMYS_CAPTURE_URL`. The latter explicitly creates copies.

## Research and workspace follow-up

Chat with Memory provides bounded explicit state and human interaction. A future Chat Workspace needs context selection and provenance, budgets and truncation, dedicated stop and cancellation behavior, branching and replay, and separately authorized tools. The existing run stop remains available.

Deep Query would accept a research question and constraints, propose a plan for review, retrieve permitted sources within a budget, extract evidence, check claims against sources and produce a cited synthesis for review. Brain Gym supplies bounded feedback and numeric checks. Loop State, routing, merge and human interaction provide explicit control flow. Copium supplies model-based checks. None supplies web search or independent source verification.

Executable reusable subgraphs with typed interfaces cannot be inserted today. Frames are presentation metadata, clipboard fragments are independent copies and Component Workshop presets copy configuration. C009 needs versioned interfaces, boundary validation, nested execution and inspection, recursion and budget rules. C008 needs approved search, retrieval, source provenance and claim verification. These gaps are recorded in [roadmap](ROADMAP.md) and [backlog](BACKLOG.md).

## Verification

Node 24.24.0 verification results are recorded in [Status](STATUS.md). No live model inference or provider probe was performed. No push or release was performed. Stop before C006.3.

- Node 24.24.0 clean offline installation and `npm run check` passed, including 139 deterministic tests.
- `npm run build` passed with the existing Vite chunk-size warning.
- The final production Playwright run passed 123 tests and skipped one opt-in recording capture. The isolated test copy used port 4500.
- An initial run exposed a toast covering Use template. A document-level dialog portal resolved the overlap. A focused run passed 17 tests, including inline failure and retry.
- Integration tests verify unchanged counts while browsing, unique active scenarios and graph signatures, retained legacy projects, atomic creation and independent copies. Browser tests cover archive navigation, preview switching and both viewport sizes.
