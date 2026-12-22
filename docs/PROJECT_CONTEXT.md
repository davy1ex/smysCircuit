# Project context

**Snapshot date** 2026-12-22

**Baseline** `00c89bd` before PF-006.2 UI repairs. Check Git HEAD for the review checkpoint.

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

Stage 6 separates [Conversation View actions](CONVERSATION_PREPARATION.md#view-actions-and-the-editor) from generic editor controls. Stages 1–5 were accepted after diff review. PF-006.2 repairs library description search, menu focus and responsive Context placement. Node 24.24.0 check passed 202 tests and build passed. Full browser regression passed 176, failed 0, skipped 1 and left 0 unrun. See [Status](STATUS.md) for evidence. PF-006 and PF-006.2 await owner acceptance. No live services were used.

C006.1–5 release preparation, C007.1–2.1 instrumentation, CW.1–3 workspace features and C008.1 bounded research have implementation evidence. CW.4 overlaps research and remains partial. Owner acceptance and publication are separate from implementation.

The baseline audit passed Node 24 lint, typecheck, 195 deterministic tests, production build and four focused production browser tests using local fixtures. The build retains a Vite chunk-size warning. The full browser suite and clean install were not repeated in that audit. The [historical live report](C008_1_FINAL_LIVE_ACCEPTANCE.md) records successful public-page reads and a local model dialogue, with limits on independent discussion retrieval. No new live inference or owner sign-off is established.

## Open issues

- Manual owner acceptance and a clean-install gate remain open for this checkpoint.

- Chat controls depend on recognized topology. Unrecognized graphs remain usable in the editor.
- Search results, dates and page access depend on upstream services. Reddit access and reliable independent discussion retrieval remain limited. Video transcripts are unavailable.
- Cross-conversation and Knowledge search, ephemeral retention and deletion of derived data need explicit privacy decisions.
- General tool execution, executable subworkflows, scheduling and external automation remain deferred. C007.3–5 and C009–C010 lack completed implementation evidence.
- Physical trackpad review and broader live quality checks remain separate acceptance work.

## Recommended next step

Review the PF-006.2 results in [Status](STATUS.md) and the [workspace acceptance procedure](PLATFORM_WORKSPACE_UX.md#manual-acceptance). Review the [View action boundary](CONVERSATION_PREPARATION.md#view-actions-and-the-editor) before accepting stage 6. Stage 7 requires separate approval.

## Sources

[Product vision / PRD](PRD.md) · [Architecture](ARCHITECTURE.md) · [Feature inventory](FEATURE_MATRIX.md) · [Decision register](DECISIONS.md) · [Roadmap](ROADMAP.md) · [Status and verification](STATUS.md)
