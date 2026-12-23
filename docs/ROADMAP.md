# Product roadmap

This is the current scope register. No date or next implementation is authorized by this document. Historical plans and checkpoint wording remain in [Roadmap history](ROADMAP_HISTORY.md). See [Status](STATUS.md) for evidence and [Backlog](BACKLOG.md) for deferred ideas.

## Delivered and review state

| Track | Current evidence and boundary |
|---|---|
| C001–C005 | Core workbench, typed context, bounded execution, human interaction, knowledge, conversation composition and component workshop exist. Individual acceptance records and limits are in [Status](STATUS.md). |
| C006.1–5 | Workflow library, template gallery, settings and provider UX implemented; release engineering candidate documented. [C006.5 review](C006_5_RELEASE_REVIEW.md) is historical, with publication and owner review separate. Subsequent commits extend the product. |
| C007.1–2.1 | Inference metrics and context measurement/inspection implemented. [Metrics review](C007_1_REVIEW.md), [context review](C007_2_1_REVIEW.md). C007.3–5 have no matching delivery evidence found. |
| CW.1–3 | Chat controls, branching, transfer, graph/conversation separation and versioned Markdown workspace implemented. [CW.2.3](CW_2_3_REVIEW.md), [CW.3](CW_3_DOCUMENT_WORKSPACE.md), [separation](WORKFLOW_CONVERSATION_SEPARATION.md). Owner acceptance is not inferred from tests. |
| Standalone Researcher | [Bounded canvas workflow](RESEARCHER.md) reuses the C008.1 nodes. Owner review remains open. |
| C008.1 | Bounded search, SearXNG/Brave adapters, source inspection and model-driven research implemented. [Live acceptance report](C008_1_FINAL_LIVE_ACCEPTANCE.md) documents limited local observations. [Graph-driven chat](GRAPH_DRIVEN_CHAT.md) explains the explicit branch. |

C006, C007, C008 and CW are overlapping tracks, not a single release sequence. C009 and C010 remain direction labels. CW.4 search overlaps C008.1; the original CW.4–6 planning labels do not establish completion. No C009 or C010 implementation checkpoint was found in the reviewed history.

## Pipeline-first track

Stages 1–5 cover the audit, contract design, [conversation preparation and graph modules](CONVERSATION_PREPARATION.md), and [run policy](RUN_POLICY.md). Stages 6 and 6.2 have owner acceptance. Stage 7 [explicit source selection](SOURCE_SELECTION.md) has owner acceptance. Stage 8 is in [final review](PIPELINE_FIRST_FINAL_REVIEW.md) and awaits owner acceptance. See [contracts](PIPELINE_FIRST_CONTRACTS.md).

## Proposed order

1. **Owner review of current graph-driven research and workspace.** Reproduce the focused fixture checks and review the supported chat topology, source failures and document conflicts. Decide whether current acceptance criteria are met.
2. **Resolve remaining CW scope.** Define CW.5 search across conversations and authorized knowledge, with provenance, deletion and retention rules. Review CW.6 real-work evaluation separately. Avoid indexing excluded material. This depends on owner decisions about privacy and retention.
3. **Choose the next platform track.** C007.3–5 experiments need explicit measurement and budget contracts. C009 needs a capability threat model, authorization, bounded tool execution and typed reusable workflow interfaces. Agree on a small vertical slice before implementation.
4. **C010 automation.** Follow approved side-effect and durable budget contracts. Require explicit triggers, limits, cancellation and auditable execution before unattended runs.

These are proposals, not owner commitments. Prioritization, new network or filesystem capabilities, publication and live inference require separate authorization. Completion criteria for each slice must include executable examples, tests, manual acceptance and updated documentation.
