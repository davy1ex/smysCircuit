# Project context

**Snapshot date** 2026-12-21

**Baseline** `9cd8b22` on `main`, before the pipeline-first design checkpoint. Check Git status and newer commits before relying on this handoff.

## Product vision

SMYS Circuits is a local visual platform for composing reusable nodes into inspectable AI graphs, inspired by ComfyUI. Authors connect typed ports to control what each operation receives. The same components can support inference laboratories, model comparisons, research, document work, human review and multi-participant processes.

Chat Workspace is one specialized view of supported conversation graphs. The canvas remains the construction surface and ordinary workflows can run without Conversation Viewer. Agents and automation are longer-term directions with additional capability and security decisions ahead.

## What exists

- Graph editor with typed connections, templates, local workflow library, node inspection, operator controls and portable definitions.
- Sequential registry-based execution with explicit inputs, streaming evidence, cancellation, scoped runs, pins, bounded feedback and durable single-use human actions.
- Configurable model providers, generation controls, request inspection, reported usage and timing, estimated cost and context measurement.
- Local Knowledge profiles and imported text files, selected explicitly as context. Private external transfer requires separate plan-bound approval.
- Conversations with independent histories, branches, reviewed transfer and pinned graph revisions. Markdown documents have immutable revisions and explicitly imported working files.
- Bounded web search through Brave or configured SearXNG, public-page inspection and source evidence. A model-driven research example can select directly connected research tools within fixed limits.
- Reviewed source components and configuration presets extend the existing registry. Templates include model comparison, context experiments, document analysis and research.

## Architecture to preserve

The [workflow contract](../packages/contracts/src/index.ts) stores graph structure and presentation. [Data types](../packages/contracts/src/data.ts) use exact wire compatibility. The [registry](../packages/components/src/index.ts) supplies handlers and manifests; the [engine](../apps/server/src/modules/execution/application/engine.ts) validates, plans and executes them. Nodes consume committed values. Streaming previews do not schedule downstream work.

Definitions, run snapshots, artifacts, conversations, Knowledge and provider bindings have separate identities. SQLite stores local records and a separate vault key protects provider credentials. Many stored bodies can contain private plaintext. Back up the stopped data directory and key together.

Canvas, Operator Dock and conversation views share run state. Chat controls recognize supported graph shapes and can adjust per-turn snapshot configuration. Search nodes belong to the saved research graphs. Different conversations may run concurrently, with one active turn each; ordinary workflow runs are exclusive. Node scheduling remains sequential.

## Stage and acceptance

Stage 2 of 8 records the [pipeline-first contracts](PIPELINE_FIRST_CONTRACTS.md), following the [stage 1 audit](PIPELINE_FIRST_ARCHITECTURE_AUDIT.md). This checkpoint changes documentation only. Review the preparation boundary and policy decisions before authorizing stage 3. Runtime refactoring has not started. Stage 1 passed Node 24 checks, build and three focused fixture browser tests. Stage 2 verifies documentation links and proposed signatures. No live services were used.

C006.1–5 release preparation, C007.1–2.1 instrumentation, CW.1–3 workspace features and C008.1 bounded research have implementation evidence. CW.4 overlaps research and remains partial. Owner acceptance and publication are separate from implementation.

The baseline audit passed Node 24 lint, typecheck, 195 deterministic tests, production build and four focused production browser tests using local fixtures. The build retains a Vite chunk-size warning. The full browser suite and clean install were not repeated in that audit. The [historical live report](C008_1_FINAL_LIVE_ACCEPTANCE.md) records successful public-page reads and a local model dialogue, with limits on independent discussion retrieval. No new live inference or owner sign-off is established.

## Open issues

- Chat controls depend on recognized topology. Unrecognized graphs remain usable in the editor.
- Search results, dates and page access depend on upstream services. Reddit access and reliable independent discussion retrieval remain limited. Video transcripts are unavailable.
- Cross-conversation and Knowledge search, ephemeral retention and deletion of derived data need explicit privacy decisions.
- General tool execution, executable subworkflows, scheduling and external automation remain deferred. C007.3–5 and C009–C010 lack completed implementation evidence.
- Physical trackpad review and broader live quality checks remain separate acceptance work.

## Recommended next step

Review the proposed [pipeline-first contracts](PIPELINE_FIRST_CONTRACTS.md), especially preparation order, plan binding, loop caps and admission. Obtain owner approval before stage 3. Other product tracks remain outside this design checkpoint.

## Sources

[Product vision / PRD](PRD.md) · [Architecture](ARCHITECTURE.md) · [Feature inventory](FEATURE_MATRIX.md) · [Decision register](DECISIONS.md) · [Roadmap](ROADMAP.md) · [Status and verification](STATUS.md)
