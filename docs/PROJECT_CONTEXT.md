# Project context

**Snapshot date** 2026-12-22

**Baseline** `8d315ac` before PF-007. Check Git HEAD for the review checkpoint.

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

Stages 1–6 and PF-006.2 have owner acceptance. Stage 7 consolidates [explicit source selection](SOURCE_SELECTION.md) for ordinary and Conversation graphs. Shared mapping preserves source identity, revision and sensitivity. The existing executor retains planning, authorization and evidence. PF-007 awaits owner review. Stage 8 requires separate approval.

C006.1–5 release preparation, C007.1–2.1 instrumentation, CW.1–3 workspace features and C008.1 bounded research have implementation evidence. CW.4 overlaps research and remains partial. Owner acceptance and publication are separate from implementation.

The baseline audit passed Node 24 lint, typecheck, 195 deterministic tests, production build and four focused production browser tests using local fixtures. The build retains a Vite chunk-size warning. The full browser suite and clean install were not repeated in that audit. The [historical live report](C008_1_FINAL_LIVE_ACCEPTANCE.md) records successful public-page reads and a local model dialogue, with limits on independent discussion retrieval. No new live inference or owner sign-off is established.

## Verification

Node 24.24.0 check passed 204 tests and build passed with the existing Vite chunk-size warning. An isolated offline clean install passed with install-script warnings. Two complete browser runs each had 175 passed, 1 failed and 1 skipped with 0 unrun and 0 global errors. A search settings race was fixed and verified in three focused runs. A Genesis layout timeout did not reproduce in five focused runs. The final complete browser repeat passed 176, skipped 1 opt-in capture, failed 0 and left 0 unrun, with 0 global errors. No live services were used.

## Open issues

- PF-007 owner acceptance remains open. See [Status](STATUS.md) for verification and remaining limits.

- Chat controls depend on recognized topology. Unrecognized graphs remain usable in the editor.
- Search results, dates and page access depend on upstream services. Reddit access and reliable independent discussion retrieval remain limited. Video transcripts are unavailable.
- Cross-conversation and Knowledge search, ephemeral retention and deletion of derived data need explicit privacy decisions.
- General tool execution, executable subworkflows, scheduling and external automation remain deferred. C007.3–5 and C009–C010 lack completed implementation evidence.
- Physical trackpad review and broader live quality checks remain separate acceptance work.

## Recommended next step

Review [source selection](SOURCE_SELECTION.md) and its manual acceptance procedure. Decide whether to accept PF-007. Stage 8 remains unstarted and requires separate approval.

## Sources

[Product vision / PRD](PRD.md) · [Architecture](ARCHITECTURE.md) · [Feature inventory](FEATURE_MATRIX.md) · [Decision register](DECISIONS.md) · [Roadmap](ROADMAP.md) · [Status and verification](STATUS.md)
